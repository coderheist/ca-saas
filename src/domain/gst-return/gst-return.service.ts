// ===========================================
// GST Return Module - Service
// ===========================================
// Business logic for GST return lifecycle
// ===========================================

import { prisma } from '@/lib/prisma';
import { logger } from '@/infrastructure/logging/logger';
import type {
  GSTReturn,
  GSTReturnWithClient,
  GSTReturnWithProofs,
  GSTReturnProof,
  CreateGSTReturnInput,
  UpdateGSTReturnStatusInput,
  ListGSTReturnsQuery,
  ListGSTReturnsResult,
  GSTReturnStatus,
  ProofType,
} from './gst-return.types';
import {
  GSTReturnNotFoundError,
  DuplicateReturnError,
  ProofRequiredError,
} from './gst-return.types';
import {
  validateTransition,
  requiresProofForTransition,
  canDeleteReturnByStatus,
} from './status-machine';

// ===========================================
// Create GST Return
// ===========================================

/**
 * Create a new GST return
 * Idempotent: will fail if return for same client/type/period exists
 */
export async function createGSTReturn(
  firmId: string,
  userId: string,
  input: CreateGSTReturnInput,
  correlationId: string
): Promise<GSTReturn> {
  const log = logger.child({
    module: 'gst-return',
    action: 'CREATE_RETURN',
    firmId,
    userId,
    correlationId,
  });

  log.info({ input }, 'Creating GST return');

  // Check for existing return
  const existing = await prisma.gSTReturn.findFirst({
    where: {
      clientId: input.clientId,
      returnType: input.returnType,
      period: input.period,
      deletedAt: null,
    },
  });

  if (existing) {
    throw new DuplicateReturnError(
      input.clientId,
      input.returnType,
      input.period
    );
  }

  // Verify client belongs to firm
  const client = await prisma.client.findFirst({
    where: {
      id: input.clientId,
      firmId,
      deletedAt: null,
    },
  });

  if (!client) {
    throw new GSTReturnNotFoundError(input.clientId);
  }

  // Calculate default due date if not provided
  const dueDate = input.dueDate
    ? new Date(input.dueDate)
    : calculateDefaultDueDate(input.returnType, input.period);

  // Create return
  const gstReturn = await prisma.gSTReturn.create({
    data: {
      firmId,
      clientId: input.clientId,
      returnType: input.returnType,
      period: input.period,
      financialYear: input.financialYear,
      status: 'DRAFT',
      dueDate,
      notes: input.notes,
    },
  });

  // Link to compliance task if provided
  if (input.complianceTaskId) {
    await prisma.complianceTask.update({
      where: { id: input.complianceTaskId },
      data: { gstReturnId: gstReturn.id },
    });
  }

  log.info({ returnId: gstReturn.id }, 'GST return created');

  return mapPrismaToReturn(gstReturn);
}

// ===========================================
// Update Return Status
// ===========================================

/**
 * Update GST return status
 * Validates transition and enforces proof requirement for FILED
 */
export async function updateReturnStatus(
  firmId: string,
  userId: string,
  input: UpdateGSTReturnStatusInput,
  correlationId: string
): Promise<GSTReturn> {
  const log = logger.child({
    module: 'gst-return',
    action: 'UPDATE_STATUS',
    firmId,
    userId,
    returnId: input.returnId,
    correlationId,
  });

  log.info({ newStatus: input.status }, 'Updating return status');

  // Get existing return
  const existing = await prisma.gSTReturn.findFirst({
    where: {
      id: input.returnId,
      firmId,
      deletedAt: null,
    },
    include: {
      proofs: true,
    },
  });

  if (!existing) {
    throw new GSTReturnNotFoundError(input.returnId);
  }

  const currentStatus = existing.status as GSTReturnStatus;
  const newStatus = input.status;

  // Validate transition
  validateTransition(currentStatus, newStatus);

  // Check proof requirement for FILED status
  if (requiresProofForTransition(currentStatus, newStatus)) {
    if (existing.proofs.length === 0) {
      throw new ProofRequiredError();
    }
  }

  // Prepare update data
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const updateData: any = {
    status: newStatus,
  };

  // Set prepared info
  if (newStatus === 'PREPARED' && !existing.preparedBy) {
    updateData.preparedBy = userId;
    updateData.preparedAt = new Date();
  }

  // Set filed info
  if (newStatus === 'FILED') {
    updateData.filedBy = userId;
    updateData.filedAt = new Date();
    if (input.arn) {
      updateData.arn = input.arn;
    }
  }

  // Add notes if provided
  if (input.notes) {
    updateData.notes = input.notes;
  }

  // Update return
  const updated = await prisma.gSTReturn.update({
    where: { id: input.returnId },
    data: updateData,
  });

  log.info(
    { returnId: updated.id, from: currentStatus, to: newStatus },
    'Return status updated'
  );

  return mapPrismaToReturn(updated);
}

// ===========================================
// Upload Proof
// ===========================================

/**
 * Upload proof document for GST return
 * Proofs are append-only (immutable)
 */
export async function uploadProof(
  firmId: string,
  userId: string,
  returnId: string,
  file: {
    fileName: string;
    fileUrl: string;
    fileSize: number;
    mimeType: string;
  },
  proofType: ProofType,
  notes: string | undefined,
  correlationId: string
): Promise<GSTReturnProof> {
  const log = logger.child({
    module: 'gst-return',
    action: 'UPLOAD_PROOF',
    firmId,
    userId,
    returnId,
    correlationId,
  });

  log.info({ fileName: file.fileName, proofType }, 'Uploading proof');

  // Verify return exists and belongs to firm
  const gstReturn = await prisma.gSTReturn.findFirst({
    where: {
      id: returnId,
      firmId,
      deletedAt: null,
    },
  });

  if (!gstReturn) {
    throw new GSTReturnNotFoundError(returnId);
  }

  // Create proof record (append-only)
  const proof = await prisma.gSTReturnProof.create({
    data: {
      gstReturnId: returnId,
      fileName: file.fileName,
      fileUrl: file.fileUrl,
      fileSize: file.fileSize,
      mimeType: file.mimeType,
      uploadedBy: userId,
      proofType,
      notes,
    },
  });

  log.info({ proofId: proof.id }, 'Proof uploaded');

  return {
    id: proof.id,
    gstReturnId: proof.gstReturnId,
    fileName: proof.fileName,
    fileUrl: proof.fileUrl,
    fileSize: proof.fileSize,
    mimeType: proof.mimeType,
    uploadedBy: proof.uploadedBy,
    uploadedAt: proof.uploadedAt,
    proofType: proof.proofType as ProofType,
    notes: proof.notes,
  };
}

// ===========================================
// Delete GST Return (Soft Delete - Draft Only)
// ===========================================

/**
 * Soft delete a GST return
 * Only DRAFT returns can be deleted
 */
export async function deleteGSTReturn(
  firmId: string,
  returnId: string,
  correlationId: string
): Promise<void> {
  const log = logger.child({
    module: 'gst-return',
    action: 'DELETE_RETURN',
    firmId,
    returnId,
    correlationId,
  });

  log.info('Deleting GST return');

  // Get existing return
  const existing = await prisma.gSTReturn.findFirst({
    where: {
      id: returnId,
      firmId,
      deletedAt: null,
    },
  });

  if (!existing) {
    throw new GSTReturnNotFoundError(returnId);
  }

  // Check if return can be deleted
  if (!canDeleteReturnByStatus(existing.status as GSTReturnStatus)) {
    const { CannotDeleteFiledReturnError } = await import('./gst-return.types');
    throw new CannotDeleteFiledReturnError();
  }

  // Soft delete the return
  await prisma.gSTReturn.update({
    where: { id: returnId },
    data: { deletedAt: new Date() },
  });

  log.info('GST return deleted successfully');
}

// ===========================================
// Get Return by ID
// ===========================================

/**
 * Get GST return with proofs
 */
export async function getReturnById(
  firmId: string,
  returnId: string,
  correlationId: string
): Promise<GSTReturnWithProofs> {
  const log = logger.child({
    module: 'gst-return',
    action: 'GET_RETURN',
    firmId,
    returnId,
    correlationId,
  });

  log.debug('Fetching return');

  const gstReturn = await prisma.gSTReturn.findFirst({
    where: {
      id: returnId,
      firmId,
      deletedAt: null,
    },
    include: {
      proofs: {
        orderBy: { uploadedAt: 'desc' },
      },
      client: {
        select: {
          id: true,
          businessName: true,
          gstin: true,
        },
      },
    },
  });

  if (!gstReturn) {
    throw new GSTReturnNotFoundError(returnId);
  }

  return {
    ...mapPrismaToReturn(gstReturn),
    client: gstReturn.client,
    proofs: gstReturn.proofs.map((p) => ({
      id: p.id,
      gstReturnId: p.gstReturnId,
      fileName: p.fileName,
      fileUrl: p.fileUrl,
      fileSize: p.fileSize,
      mimeType: p.mimeType,
      uploadedBy: p.uploadedBy,
      uploadedAt: p.uploadedAt,
      proofType: p.proofType as ProofType,
      notes: p.notes,
    })),
  };
}

// ===========================================
// List Returns
// ===========================================

/**
 * List GST returns with filters
 */
export async function listReturns(
  firmId: string,
  query: ListGSTReturnsQuery,
  assignedToUserId: string | null,
  correlationId: string
): Promise<ListGSTReturnsResult> {
  const log = logger.child({
    module: 'gst-return',
    action: 'LIST_RETURNS',
    firmId,
    correlationId,
  });

  log.debug({ query }, 'Listing returns');

  const { clientId, returnType, status, period, financialYear, page, limit } = query;
  const skip = (page - 1) * limit;

  // Build where clause
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const where: any = {
    firmId,
    deletedAt: null,
  };

  if (clientId) where.clientId = clientId;
  if (returnType) where.returnType = returnType;
  if (status) where.status = status;
  if (period) where.period = period;
  if (financialYear) where.financialYear = financialYear;

  // For staff, filter by assigned clients
  if (assignedToUserId) {
    where.client = {
      assignments: {
        some: {
          deletedAt: null,
          firmMember: {
            userId: assignedToUserId,
            deletedAt: null,
          },
        },
      },
    };
  }

  // Get returns with client info
  const [returns, total] = await Promise.all([
    prisma.gSTReturn.findMany({
      where,
      include: {
        client: {
          select: {
            id: true,
            businessName: true,
            gstin: true,
          },
        },
      },
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
      skip,
      take: limit,
    }),
    prisma.gSTReturn.count({ where }),
  ]);

  // Get summary counts
  const [draft, prepared, filed] = await Promise.all([
    prisma.gSTReturn.count({ where: { ...where, status: 'DRAFT' } }),
    prisma.gSTReturn.count({ where: { ...where, status: 'PREPARED' } }),
    prisma.gSTReturn.count({ where: { ...where, status: 'FILED' } }),
  ]);

  log.debug({ total, draft, prepared, filed }, 'Returns retrieved');

  return {
    returns: returns.map((r) => ({
      ...mapPrismaToReturn(r),
      client: r.client,
    })),
    total,
    page,
    limit,
    hasMore: skip + returns.length < total,
    summary: { draft, prepared, filed },
  };
}

// ===========================================
// Soft Delete Return
// ===========================================

/**
 * Soft delete a GST return
 * Only DRAFT returns can be deleted
 */
export async function deleteReturn(
  firmId: string,
  returnId: string,
  userId: string,
  correlationId: string
): Promise<void> {
  const log = logger.child({
    module: 'gst-return',
    action: 'DELETE_RETURN',
    firmId,
    returnId,
    userId,
    correlationId,
  });

  log.info('Deleting return');

  const gstReturn = await prisma.gSTReturn.findFirst({
    where: {
      id: returnId,
      firmId,
      deletedAt: null,
    },
  });

  if (!gstReturn) {
    throw new GSTReturnNotFoundError(returnId);
  }

  // Check if can delete based on status
  if (!canDeleteReturnByStatus(gstReturn.status as GSTReturnStatus)) {
    throw new GSTReturnNotFoundError(returnId); // Don't reveal that it exists
  }

  // Soft delete
  await prisma.gSTReturn.update({
    where: { id: returnId },
    data: { deletedAt: new Date() },
  });

  log.info('Return soft deleted');
}

// ===========================================
// Helper Functions
// ===========================================

/**
 * Calculate default due date based on return type and period
 */
function calculateDefaultDueDate(
  returnType: string,
  period: string
): Date {
  const [year, month] = period.split('-').map(Number);
  const periodDate = new Date(year, month - 1, 1);

  switch (returnType) {
    case 'GSTR1':
      // GSTR-1 due on 11th of following month
      return new Date(year, month, 11);
    case 'GSTR3B':
      // GSTR-3B due on 20th of following month
      return new Date(year, month, 20);
    case 'GSTR9':
    case 'GSTR9C':
      // Annual returns due on Dec 31 of following year
      return new Date(year + 1, 11, 31);
    default:
      // Default to end of following month
      return new Date(year, month + 1, 0);
  }
}

/**
 * Map Prisma result to domain type
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapPrismaToReturn(data: any): GSTReturn {
  return {
    id: data.id,
    firmId: data.firmId,
    clientId: data.clientId,
    returnType: data.returnType,
    period: data.period,
    financialYear: data.financialYear,
    status: data.status,
    taxableValue: data.taxableValue ? Number(data.taxableValue) : null,
    igst: data.igst ? Number(data.igst) : null,
    cgst: data.cgst ? Number(data.cgst) : null,
    sgst: data.sgst ? Number(data.sgst) : null,
    cess: data.cess ? Number(data.cess) : null,
    totalTax: data.totalTax ? Number(data.totalTax) : null,
    preparedBy: data.preparedBy,
    preparedAt: data.preparedAt,
    filedBy: data.filedBy,
    filedAt: data.filedAt,
    arn: data.arn,
    dueDate: data.dueDate,
    notes: data.notes,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt,
  };
}
