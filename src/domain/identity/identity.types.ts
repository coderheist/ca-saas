// ===========================================
// Identity Module - Type Definitions
// ===========================================
// Core types for Identity, Firm & Role Management
// ===========================================

import { z } from 'zod';

// ===========================================
// Enums
// ===========================================

export const FirmRoleEnum = {
  CA_OWNER: 'CA_OWNER',
  CA_PARTNER: 'CA_PARTNER',
  CA_STAFF: 'CA_STAFF',
  BUSINESS_CLIENT: 'BUSINESS_CLIENT',
} as const;

export type FirmRole = keyof typeof FirmRoleEnum;

// ===========================================
// Session Types
// ===========================================

export interface SessionContext {
  userId: string;
  firmId: string | null;
  role: FirmRole | null;
  correlationId: string;
}

export interface AuthenticatedSession extends SessionContext {
  firmId: string;
  role: FirmRole;
}

// ===========================================
// Domain Entity Types
// ===========================================

export interface User {
  id: string;
  email: string;
  name: string | null;
  createdAt: Date;
  deletedAt: Date | null;
}

export interface Firm {
  id: string;
  name: string;
  slug: string;
  ownerId: string;
  createdAt: Date;
  deletedAt: Date | null;
}

export interface FirmMember {
  id: string;
  firmId: string;
  userId: string;
  role: FirmRole;
  isActive: boolean;
  invitedAt: Date;
  joinedAt: Date | null;
  createdAt: Date;
  deletedAt: Date | null;
}

// ===========================================
// DTOs (Data Transfer Objects)
// ===========================================

// Create Firm
export const CreateFirmSchema = z.object({
  firmName: z.string().min(2, 'Firm name must be at least 2 characters').max(100),
});

export type CreateFirmInput = z.infer<typeof CreateFirmSchema>;

export interface CreateFirmResult {
  firmId: string;
  firmName: string;
  slug: string;
  role: FirmRole;
}

// Invite Member
export const InviteMemberSchema = z.object({
  email: z.string().email('Invalid email address'),
  role: z.enum(['CA_PARTNER', 'CA_STAFF', 'BUSINESS_CLIENT']),
  permissions: z.object({
    canManageClients: z.boolean().optional(),
    canManageCompliance: z.boolean().optional(),
    canViewReports: z.boolean().optional(),
    canManageBilling: z.boolean().optional(),
    canInviteMembers: z.boolean().optional(),
  }).optional(),
});

export type InviteMemberInput = z.infer<typeof InviteMemberSchema>;

export interface InviteMemberResult {
  memberId: string;
  email: string;
  role: FirmRole;
  invitedAt: Date;
}

// Get Current User
export interface CurrentUserResult {
  userId: string;
  email: string;
  name: string | null;
  firmId: string | null;
  firmName: string | null;
  role: FirmRole | null;
  permissions: UserPermissions | null;
}

export interface UserPermissions {
  canManageClients: boolean;
  canManageCompliance: boolean;
  canViewReports: boolean;
  canManageBilling: boolean;
  canInviteMembers: boolean;
}

// ===========================================
// Error Types
// ===========================================

export class IdentityError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly statusCode: number = 400
  ) {
    super(message);
    this.name = 'IdentityError';
  }
}

export class FirmAlreadyExistsError extends IdentityError {
  constructor(userId: string) {
    super(
      'User already owns a firm',
      'FIRM_ALREADY_EXISTS',
      409
    );
  }
}

export class FirmNotFoundError extends IdentityError {
  constructor(firmId: string) {
    super(
      'Firm not found',
      'FIRM_NOT_FOUND',
      404
    );
  }
}

export class UnauthorizedError extends IdentityError {
  constructor(message = 'Unauthorized access') {
    super(message, 'UNAUTHORIZED', 401);
  }
}

export class ForbiddenError extends IdentityError {
  constructor(message = 'Forbidden: insufficient permissions') {
    super(message, 'FORBIDDEN', 403);
  }
}

export class UserNotFoundError extends IdentityError {
  constructor(identifier: string) {
    super(
      'User not found',
      'USER_NOT_FOUND',
      404
    );
  }
}

export class MemberAlreadyExistsError extends IdentityError {
  constructor(email: string, firmId: string) {
    super(
      'User is already a member of this firm',
      'MEMBER_ALREADY_EXISTS',
      409
    );
  }
}
