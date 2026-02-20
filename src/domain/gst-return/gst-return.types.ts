// ===========================================
// GST Return Module - Type Definitions
// ===========================================
// Core types for GST Return Tracking & Audit Trail
// ===========================================

import { z } from 'zod';

// ===========================================
// Enums (matching Prisma)
// ===========================================

export const GSTReturnTypeEnum = {
  GSTR1: 'GSTR1',
  GSTR2A: 'GSTR2A',
  GSTR2B: 'GSTR2B',
  GSTR3B: 'GSTR3B',
  GSTR4: 'GSTR4',
  GSTR9: 'GSTR9',
  GSTR9C: 'GSTR9C',
} as const;

export type GSTReturnType = keyof typeof GSTReturnTypeEnum;

export const GSTReturnStatusEnum = {
  DRAFT: 'DRAFT',
  PREPARED: 'PREPARED',
  FILED: 'FILED',
} as const;

export type GSTReturnStatus = keyof typeof GSTReturnStatusEnum;

export const ProofTypeEnum = {
  FILING_ACKNOWLEDGMENT: 'FILING_ACKNOWLEDGMENT',
  PORTAL_SCREENSHOT: 'PORTAL_SCREENSHOT',
  CHALLAN: 'CHALLAN',
  OTHER: 'OTHER',
} as const;

export type ProofType = keyof typeof ProofTypeEnum;

// ===========================================
// Domain Entity Types
// ===========================================

export interface GSTReturn {
  id: string;
  firmId: string;
  clientId: string;
  returnType: GSTReturnType;
  period: string; // YYYY-MM
  financialYear: string;
  status: GSTReturnStatus;
  taxableValue: number | null;
  igst: number | null;
  cgst: number | null;
  sgst: number | null;
  cess: number | null;
  totalTax: number | null;
  preparedBy: string | null;
  preparedAt: Date | null;
  filedBy: string | null;
  filedAt: Date | null;
  arn: string | null;
  dueDate: Date;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface GSTReturnWithClient extends GSTReturn {
  client: {
    id: string;
    businessName: string;
    gstin: string | null;
  };
}

export interface GSTReturnWithProofs extends GSTReturn {
  proofs: GSTReturnProof[];
  client?: {
    id: string;
    businessName: string;
    gstin: string | null;
  };
}

export interface GSTReturnProof {
  id: string;
  gstReturnId: string;
  fileName: string;
  fileUrl: string;
  fileSize: number;
  mimeType: string;
  uploadedBy: string;
  uploadedAt: Date;
  proofType: ProofType;
  notes: string | null;
}

// ===========================================
// Validation Schemas
// ===========================================

export const CreateGSTReturnSchema = z.object({
  clientId: z.string().min(1, 'Client ID is required'),
  returnType: z.enum(['GSTR1', 'GSTR3B', 'GSTR9', 'GSTR9C']),
  period: z.string().regex(/^\d{4}-\d{2}$/, 'Period must be YYYY-MM format'),
  financialYear: z.string().regex(/^\d{4}-\d{2}$/, 'Financial year must be YYYY-YY format'),
  dueDate: z.string().datetime().optional(),
  notes: z.string().max(2000).optional(),
  // Optional: Link to compliance task
  complianceTaskId: z.string().optional(),
});

export type CreateGSTReturnInput = z.infer<typeof CreateGSTReturnSchema>;

export const UpdateGSTReturnStatusSchema = z.object({
  returnId: z.string().min(1, 'Return ID is required'),
  status: z.enum(['PREPARED', 'FILED']),
  // Required when marking as FILED
  arn: z.string().optional(),
  notes: z.string().max(2000).optional(),
});

export type UpdateGSTReturnStatusInput = z.infer<typeof UpdateGSTReturnStatusSchema>;

export const UploadProofSchema = z.object({
  returnId: z.string().min(1, 'Return ID is required'),
  proofType: z.enum(['FILING_ACKNOWLEDGMENT', 'PORTAL_SCREENSHOT', 'CHALLAN', 'OTHER']),
  notes: z.string().max(500).optional(),
});

export type UploadProofInput = z.infer<typeof UploadProofSchema>;

export const ListGSTReturnsSchema = z.object({
  clientId: z.string().optional(),
  returnType: z.enum(['GSTR1', 'GSTR2A', 'GSTR2B', 'GSTR3B', 'GSTR4', 'GSTR9', 'GSTR9C']).optional(),
  status: z.enum(['DRAFT', 'PREPARED', 'FILED']).optional(),
  period: z.string().optional(),
  financialYear: z.string().optional(),
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
});

export type ListGSTReturnsQuery = z.infer<typeof ListGSTReturnsSchema>;

// ===========================================
// Result Types
// ===========================================

export interface ListGSTReturnsResult {
  returns: GSTReturnWithClient[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
  summary: {
    draft: number;
    prepared: number;
    filed: number;
  };
}

export interface CreateGSTReturnResult {
  return: GSTReturn;
  linkedTaskId?: string;
}

// ===========================================
// Error Classes
// ===========================================

export class GSTReturnError extends Error {
  constructor(
    message: string,
    public code: string,
    public statusCode: number = 400
  ) {
    super(message);
    this.name = 'GSTReturnError';
  }
}

export class GSTReturnNotFoundError extends GSTReturnError {
  constructor(returnId: string) {
    super(`GST return not found: ${returnId}`, 'RETURN_NOT_FOUND', 404);
  }
}

export class GSTReturnNotInFirmError extends GSTReturnError {
  constructor() {
    super('GST return does not belong to this firm', 'RETURN_NOT_IN_FIRM', 403);
  }
}

export class InvalidStatusTransitionError extends GSTReturnError {
  constructor(from: GSTReturnStatus, to: GSTReturnStatus) {
    super(
      `Invalid status transition from ${from} to ${to}`,
      'INVALID_STATUS_TRANSITION',
      400
    );
  }
}

export class DuplicateReturnError extends GSTReturnError {
  constructor(clientId: string, returnType: string, period: string) {
    super(
      `A ${returnType} return for period ${period} already exists for this client`,
      'DUPLICATE_RETURN',
      409
    );
  }
}

export class ProofRequiredError extends GSTReturnError {
  constructor() {
    super(
      'Proof document is required to mark return as FILED',
      'PROOF_REQUIRED',
      400
    );
  }
}

export class UnauthorizedReturnAccessError extends GSTReturnError {
  constructor() {
    super(
      'You do not have permission to perform this action',
      'UNAUTHORIZED_ACCESS',
      403
    );
  }
}

export class CannotDeleteFiledReturnError extends GSTReturnError {
  constructor() {
    super(
      'Cannot delete a return that is not in DRAFT status. Only draft returns can be deleted.',
      'CANNOT_DELETE_FILED_RETURN',
      400
    );
  }
}
