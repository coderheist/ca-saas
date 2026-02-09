// ===========================================
// Client Module - Client Service
// ===========================================
// Core client business logic
// ===========================================
import { prisma } from '@/lib/prisma';
import { logger } from '@/infrastructure/logging/logger';
import {
  CreateClientInput,
  CreateClientResult,
  UpdateClientInput,
  ListClientsQuery,
  ListClientsResult,
  Client,
  ClientWithAssignments,
  ClientNotFoundError,
  DuplicateGSTINError,
  ClientNotInFirmError,
  FilingFrequency,
  ClientStatus,
} from './client.types';

// ===========================================
// Create Client
// ===========================================

export async function createClient(
  firmId: string,
  input: CreateClientInput,
  correlationId: string
): Promise<CreateClientResult> {
  const log = logger.child({
    module: 'client',
    action: 'CREATE_CLIENT',
    firmId,
    correlationId,
  });

  log.info({ clientName: input.name }, 'Creating client');

  // Check GSTIN uniqueness within firm if provided
  if (input.gstin && input.gstin.trim() !== '') {
    const existingClient = await prisma.client.findFirst({
      where: {
        firmId,
        gstin: input.gstin.toUpperCase(),
        deletedAt: null,
      },
    });

    if (existingClient) {
      log.warn({ gstin: input.gstin }, 'Duplicate GSTIN within firm');
      throw new DuplicateGSTINError(input.gstin);
    }
  }

  // Create the client
  const client = await prisma.client.create({
    data: {
      firmId,
      businessName: input.name,
      gstin: input.gstin?.toUpperCase() || null,
      filingFrequency: mapFilingFrequency(input.filingFrequency),
      // Required fields with defaults
      pan: generateTempPAN(), // Placeholder - should be collected properly
      entityType: 'PRIVATE_LIMITED',
      contactPerson: input.name,
      email: `client-${Date.now()}@placeholder.com`, // Placeholder
      phone: '',
      state: 'Not Specified',
      status: 'ACTIVE',
    },
  });

  log.info({ clientId: client.id }, 'Client created successfully');

  return {
    clientId: client.id,
    name: client.businessName,
    gstin: client.gstin,
    filingFrequency: input.filingFrequency as FilingFrequency,
  };
}

// ===========================================
// Update Client
// ===========================================

export async function updateClient(
  firmId: string,
  clientId: string,
  input: UpdateClientInput,
  correlationId: string
): Promise<Client> {
  const log = logger.child({
    module: 'client',
    action: 'UPDATE_CLIENT',
    firmId,
    clientId,
    correlationId,
  });

  log.info('Updating client');

  // Verify client belongs to firm
  const existingClient = await prisma.client.findFirst({
    where: {
      id: clientId,
      firmId,
      deletedAt: null,
    },
  });

  if (!existingClient) {
    log.warn('Client not found or not in firm');
    throw new ClientNotFoundError(clientId);
  }

  // Check GSTIN uniqueness if being updated
  if (input.gstin && input.gstin.trim() !== '' && input.gstin !== existingClient.gstin) {
    const duplicateClient = await prisma.client.findFirst({
      where: {
        firmId,
        gstin: input.gstin.toUpperCase(),
        deletedAt: null,
        id: { not: clientId },
      },
    });

    if (duplicateClient) {
      log.warn({ gstin: input.gstin }, 'Duplicate GSTIN within firm');
      throw new DuplicateGSTINError(input.gstin);
    }
  }

  // Update the client
  const updated = await prisma.client.update({
    where: { id: clientId },
    data: {
      ...(input.name && { businessName: input.name }),
      ...(input.gstin !== undefined && { gstin: input.gstin?.toUpperCase() || null }),
      ...(input.filingFrequency && { filingFrequency: mapFilingFrequency(input.filingFrequency) }),
      ...(input.status && { status: mapClientStatus(input.status) }),
    },
  });

  log.info('Client updated successfully');

  return mapPrismaClientToClient(updated);
}

// ===========================================
// Get Client By ID
// ===========================================

export async function getClientById(
  firmId: string,
  clientId: string,
  correlationId: string
): Promise<ClientWithAssignments> {
  const log = logger.child({
    module: 'client',
    action: 'GET_CLIENT',
    firmId,
    clientId,
    correlationId,
  });

  log.debug('Fetching client by ID');

  const client = await prisma.client.findFirst({
    where: {
      id: clientId,
      firmId,
      deletedAt: null,
    },
    include: {
      assignments: {
        where: { deletedAt: null },
        include: {
          firmMember: {
            include: {
              user: {
                select: { id: true, name: true, email: true },
              },
            },
          },
        },
      },
    },
  });

  if (!client) {
    log.warn('Client not found');
    throw new ClientNotFoundError(clientId);
  }

  return mapPrismaClientToClientWithAssignments(client);
}

// ===========================================
// List Clients
// ===========================================

export async function listClients(
  firmId: string,
  query: ListClientsQuery,
  assignedToUserId: string | null,
  correlationId: string
): Promise<ListClientsResult> {
  const log = logger.child({
    module: 'client',
    action: 'LIST_CLIENTS',
    firmId,
    correlationId,
  });

  log.debug({ query, assignedToUserId }, 'Listing clients');

  const { search, status, page, limit } = query;
  const skip = (page - 1) * limit;

  // Build where clause
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const where: any = {
    firmId,
    deletedAt: null,
  };

  // Search filter
  if (search) {
    where.OR = [
      { businessName: { contains: search, mode: 'insensitive' } },
      { gstin: { contains: search.toUpperCase(), mode: 'insensitive' } },
    ];
  }

  // Status filter
  if (status) {
    where.status = mapClientStatus(status);
  }

  // Staff assignment filter (for CA_STAFF role)
  if (assignedToUserId) {
    where.assignments = {
      some: {
        deletedAt: null,
        firmMember: {
          userId: assignedToUserId,
          deletedAt: null,
        },
      },
    };
  }

  // Get total count
  const total = await prisma.client.count({ where });

  // Get clients
  const clients = await prisma.client.findMany({
    where,
    orderBy: { businessName: 'asc' },
    skip,
    take: limit,
  });

  log.debug({ total, count: clients.length }, 'Clients retrieved');

  return {
    clients: clients.map(mapPrismaClientToClient),
    total,
    page,
    limit,
    hasMore: skip + clients.length < total,
  };
}

// ===========================================
// Delete Client (Soft Delete)
// ===========================================

export async function deleteClient(
  firmId: string,
  clientId: string,
  correlationId: string
): Promise<void> {
  const log = logger.child({
    module: 'client',
    action: 'DELETE_CLIENT',
    firmId,
    clientId,
    correlationId,
  });

  log.info('Soft deleting client');

  // Verify client belongs to firm
  const existingClient = await prisma.client.findFirst({
    where: {
      id: clientId,
      firmId,
      deletedAt: null,
    },
  });

  if (!existingClient) {
    log.warn('Client not found or not in firm');
    throw new ClientNotFoundError(clientId);
  }

  // Soft delete the client and its assignments
  await prisma.$transaction([
    prisma.client.update({
      where: { id: clientId },
      data: { deletedAt: new Date() },
    }),
    prisma.clientAssignment.updateMany({
      where: { clientId, deletedAt: null },
      data: { deletedAt: new Date() },
    }),
  ]);

  log.info('Client soft deleted successfully');
}

// ===========================================
// Check Client Belongs to Firm
// ===========================================

export async function ensureClientInFirm(
  firmId: string,
  clientId: string
): Promise<void> {
  const client = await prisma.client.findFirst({
    where: {
      id: clientId,
      firmId,
      deletedAt: null,
    },
  });

  if (!client) {
    throw new ClientNotInFirmError();
  }
}

// ===========================================
// Helper Functions
// ===========================================

function mapFilingFrequency(freq: string): 'MONTHLY' | 'QUARTERLY' | 'ANNUALLY' {
  switch (freq) {
    case 'MONTHLY':
      return 'MONTHLY';
    case 'QUARTERLY':
      return 'QUARTERLY';
    case 'NA':
    default:
      return 'ANNUALLY';
  }
}

function mapClientStatus(status: string): 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'ARCHIVED' {
  switch (status) {
    case 'ACTIVE':
      return 'ACTIVE';
    case 'ONHOLD':
      return 'SUSPENDED';
    case 'INACTIVE':
      return 'INACTIVE';
    default:
      return 'ACTIVE';
  }
}

function mapPrismaStatusToClientStatus(status: string): ClientStatus {
  switch (status) {
    case 'ACTIVE':
      return 'ACTIVE';
    case 'SUSPENDED':
      return 'ONHOLD';
    case 'INACTIVE':
    case 'ARCHIVED':
      return 'INACTIVE';
    default:
      return 'ACTIVE';
  }
}

function mapPrismaFrequencyToFilingFrequency(freq: string | null): FilingFrequency {
  switch (freq) {
    case 'MONTHLY':
      return 'MONTHLY';
    case 'QUARTERLY':
      return 'QUARTERLY';
    default:
      return 'NA';
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapPrismaClientToClient(client: any): Client {
  return {
    id: client.id,
    firmId: client.firmId,
    name: client.businessName,
    gstin: client.gstin,
    filingFrequency: mapPrismaFrequencyToFilingFrequency(client.filingFrequency),
    status: mapPrismaStatusToClientStatus(client.status),
    createdAt: client.createdAt,
    deletedAt: client.deletedAt,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapPrismaClientToClientWithAssignments(client: any): ClientWithAssignments {
  return {
    ...mapPrismaClientToClient(client),
    assignments: client.assignments || [],
  };
}

function generateTempPAN(): string {
  // Generate a placeholder PAN - in production, this should be collected properly
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const randomLetters = Array(5)
    .fill(0)
    .map(() => letters[Math.floor(Math.random() * letters.length)])
    .join('');
  const randomNumbers = Math.floor(1000 + Math.random() * 9000);
  const randomLetter = letters[Math.floor(Math.random() * letters.length)];
  return `${randomLetters}${randomNumbers}${randomLetter}`;
}
