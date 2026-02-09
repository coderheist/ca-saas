// ===========================================
// Client Module - Type Definitions
// ===========================================
// Core types for Client Management
// ===========================================

import { z } from 'zod';

// ===========================================
// Enums
// ===========================================

export const ClientStatusEnum = {
  ACTIVE: 'ACTIVE',
  ONHOLD: 'ONHOLD',
  INACTIVE: 'INACTIVE',
} as const;

export type ClientStatus = keyof typeof ClientStatusEnum;

export const FilingFrequencyEnum = {
  MONTHLY: 'MONTHLY',
  QUARTERLY: 'QUARTERLY',
  NA: 'NA',
} as const;

export type FilingFrequency = keyof typeof FilingFrequencyEnum;

// ===========================================
// Domain Entity Types
// ===========================================

export interface Client {
  id: string;
  firmId: string;
  name: string;
  gstin: string | null;
  filingFrequency: FilingFrequency;
  status: ClientStatus;
  createdAt: Date;
  deletedAt: Date | null;
}

export interface ClientAssignment {
  id: string;
  clientId: string;
  firmMemberId: string;
  createdAt: Date;
  deletedAt: Date | null;
}

// Extended client with assignments
export interface ClientWithAssignments extends Client {
  assignments: {
    id: string;
    firmMember: {
      id: string;
      userId: string;
      user: {
        id: string;
        name: string | null;
        email: string;
      };
    };
  }[];
}

// ===========================================
// Validation Schemas
// ===========================================

// GSTIN format: 2 digits state code + 10 char PAN + 1 entity code + 1 Z + 1 checksum
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export const GSTINSchema = z
  .string()
  .toUpperCase()
  .regex(GSTIN_REGEX, 'Invalid GSTIN format')
  .optional()
  .or(z.literal(''));

// Create Client
export const CreateClientSchema = z.object({
  name: z
    .string()
    .min(2, 'Client name must be at least 2 characters')
    .max(200, 'Client name must be less than 200 characters')
    .trim(),
  gstin: GSTINSchema,
  filingFrequency: z.enum(['MONTHLY', 'QUARTERLY', 'NA']).default('MONTHLY'),
});

export type CreateClientInput = z.infer<typeof CreateClientSchema>;

export interface CreateClientResult {
  clientId: string;
  name: string;
  gstin: string | null;
  filingFrequency: FilingFrequency;
}

// Update Client
export const UpdateClientSchema = z.object({
  name: z
    .string()
    .min(2, 'Client name must be at least 2 characters')
    .max(200, 'Client name must be less than 200 characters')
    .trim()
    .optional(),
  gstin: GSTINSchema,
  filingFrequency: z.enum(['MONTHLY', 'QUARTERLY', 'NA']).optional(),
  status: z.enum(['ACTIVE', 'ONHOLD', 'INACTIVE']).optional(),
});

export type UpdateClientInput = z.infer<typeof UpdateClientSchema>;

// Assign Staff
export const AssignStaffSchema = z.object({
  staffId: z.string().min(1, 'Staff ID is required'),
});

export type AssignStaffInput = z.infer<typeof AssignStaffSchema>;

// List Clients Query
export const ListClientsQuerySchema = z.object({
  search: z.string().optional(),
  status: z.enum(['ACTIVE', 'ONHOLD', 'INACTIVE']).optional(),
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
});

export type ListClientsQuery = z.infer<typeof ListClientsQuerySchema>;

export interface ListClientsResult {
  clients: Client[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

// ===========================================
// Error Classes
// ===========================================

export class ClientError extends Error {
  constructor(
    message: string,
    public code: string,
    public statusCode: number = 400
  ) {
    super(message);
    this.name = 'ClientError';
  }
}

export class ClientNotFoundError extends ClientError {
  constructor(clientId: string) {
    super(`Client not found: ${clientId}`, 'CLIENT_NOT_FOUND', 404);
  }
}

export class DuplicateGSTINError extends ClientError {
  constructor(gstin: string) {
    super(
      `A client with GSTIN ${gstin} already exists in this firm`,
      'DUPLICATE_GSTIN',
      409
    );
  }
}

export class InvalidGSTINError extends ClientError {
  constructor(gstin: string) {
    super(`Invalid GSTIN format: ${gstin}`, 'INVALID_GSTIN', 400);
  }
}

export class StaffNotFoundError extends ClientError {
  constructor(staffId: string) {
    super(`Staff member not found: ${staffId}`, 'STAFF_NOT_FOUND', 404);
  }
}

export class StaffNotInFirmError extends ClientError {
  constructor() {
    super(
      'Staff member does not belong to this firm',
      'STAFF_NOT_IN_FIRM',
      403
    );
  }
}

export class ClientNotInFirmError extends ClientError {
  constructor() {
    super('Client does not belong to this firm', 'CLIENT_NOT_IN_FIRM', 403);
  }
}

export class UnauthorizedClientAccessError extends ClientError {
  constructor() {
    super(
      'You do not have permission to access this client',
      'UNAUTHORIZED_CLIENT_ACCESS',
      403
    );
  }
}
