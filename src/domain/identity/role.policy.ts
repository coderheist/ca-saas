// ===========================================
// Identity Module - Role Policy
// ===========================================
// Centralized role-based authorization rules
// ===========================================

import { FirmRole, FirmRoleEnum, ForbiddenError, UserPermissions } from './identity.types';

// ===========================================
// Role Hierarchy
// ===========================================

const ROLE_HIERARCHY: Record<FirmRole, number> = {
  CA_OWNER: 100,
  CA_PARTNER: 80,
  CA_STAFF: 50,
  BUSINESS_CLIENT: 10,
};

// ===========================================
// Permission Policies
// ===========================================

/**
 * Check if a role can invite new members
 */
export function canInviteMember(role: FirmRole): boolean {
  return role === FirmRoleEnum.CA_OWNER || role === FirmRoleEnum.CA_PARTNER;
}

/**
 * Check if a role can manage firm settings
 */
export function canManageFirmSettings(role: FirmRole): boolean {
  return role === FirmRoleEnum.CA_OWNER;
}

/**
 * Check if a role can delete the firm
 */
export function canDeleteFirm(role: FirmRole): boolean {
  return role === FirmRoleEnum.CA_OWNER;
}

/**
 * Check if a role can manage billing
 */
export function canManageBilling(role: FirmRole): boolean {
  return role === FirmRoleEnum.CA_OWNER;
}

/**
 * Check if a role can remove members
 */
export function canRemoveMember(actorRole: FirmRole, targetRole: FirmRole): boolean {
  // Can only remove members with lower role hierarchy
  if (actorRole === FirmRoleEnum.CA_OWNER) {
    return targetRole !== FirmRoleEnum.CA_OWNER; // Owner can't remove themselves
  }
  if (actorRole === FirmRoleEnum.CA_PARTNER) {
    return ROLE_HIERARCHY[targetRole] < ROLE_HIERARCHY.CA_PARTNER;
  }
  return false;
}

/**
 * Check if a role can change another member's role
 */
export function canChangeRole(
  actorRole: FirmRole,
  currentRole: FirmRole,
  newRole: FirmRole
): boolean {
  // Only owner can change roles
  if (actorRole !== FirmRoleEnum.CA_OWNER) {
    return false;
  }
  // Cannot change owner role
  if (currentRole === FirmRoleEnum.CA_OWNER) {
    return false;
  }
  // Cannot promote to owner
  if (newRole === FirmRoleEnum.CA_OWNER) {
    return false;
  }
  return true;
}

/**
 * Check if a role can access firm data
 */
export function canAccessFirm(role: FirmRole | null): boolean {
  return role !== null;
}

/**
 * Check if a role can manage clients
 */
export function canManageClients(role: FirmRole): boolean {
  return (
    role === FirmRoleEnum.CA_OWNER ||
    role === FirmRoleEnum.CA_PARTNER ||
    role === FirmRoleEnum.CA_STAFF
  );
}

/**
 * Check if a role can manage compliance tasks
 */
export function canManageCompliance(role: FirmRole): boolean {
  return (
    role === FirmRoleEnum.CA_OWNER ||
    role === FirmRoleEnum.CA_PARTNER ||
    role === FirmRoleEnum.CA_STAFF
  );
}

/**
 * Check if a role can view reports
 */
export function canViewReports(role: FirmRole): boolean {
  return role !== FirmRoleEnum.BUSINESS_CLIENT;
}

// ===========================================
// Policy Enforcement Helpers
// ===========================================

/**
 * Enforce that user can invite members, throws if not allowed
 */
export function enforceCanInviteMember(role: FirmRole): void {
  if (!canInviteMember(role)) {
    throw new ForbiddenError('Only CA Owners and Partners can invite members');
  }
}

/**
 * Enforce that user can manage firm settings, throws if not allowed
 */
export function enforceCanManageFirmSettings(role: FirmRole): void {
  if (!canManageFirmSettings(role)) {
    throw new ForbiddenError('Only CA Owners can manage firm settings');
  }
}

/**
 * Enforce that user can manage billing, throws if not allowed
 */
export function enforceCanManageBilling(role: FirmRole): void {
  if (!canManageBilling(role)) {
    throw new ForbiddenError('Only CA Owners can manage billing');
  }
}

/**
 * Get default permissions for a role
 */
export function getDefaultPermissions(role: FirmRole): UserPermissions {
  switch (role) {
    case FirmRoleEnum.CA_OWNER:
      return {
        canManageClients: true,
        canManageCompliance: true,
        canViewReports: true,
        canManageBilling: true,
        canInviteMembers: true,
      };
    case FirmRoleEnum.CA_PARTNER:
      return {
        canManageClients: true,
        canManageCompliance: true,
        canViewReports: true,
        canManageBilling: false,
        canInviteMembers: true,
      };
    case FirmRoleEnum.CA_STAFF:
      return {
        canManageClients: true,
        canManageCompliance: true,
        canViewReports: true,
        canManageBilling: false,
        canInviteMembers: false,
      };
    case FirmRoleEnum.BUSINESS_CLIENT:
      return {
        canManageClients: false,
        canManageCompliance: false,
        canViewReports: false,
        canManageBilling: false,
        canInviteMembers: false,
      };
  }
}

/**
 * Check if role A is higher than or equal to role B
 */
export function isRoleHigherOrEqual(roleA: FirmRole, roleB: FirmRole): boolean {
  return ROLE_HIERARCHY[roleA] >= ROLE_HIERARCHY[roleB];
}

/**
 * Get all roles that can be assigned by the given role
 */
export function getAssignableRoles(actorRole: FirmRole): FirmRole[] {
  if (actorRole === FirmRoleEnum.CA_OWNER) {
    return [FirmRoleEnum.CA_PARTNER, FirmRoleEnum.CA_STAFF, FirmRoleEnum.BUSINESS_CLIENT];
  }
  if (actorRole === FirmRoleEnum.CA_PARTNER) {
    return [FirmRoleEnum.CA_STAFF, FirmRoleEnum.BUSINESS_CLIENT];
  }
  return [];
}
