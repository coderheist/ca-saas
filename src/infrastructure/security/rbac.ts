// ===========================================
// Infrastructure - RBAC (Role-Based Access Control)
// ===========================================
// Centralized access control for all modules
// ===========================================

import { logger } from '@/infrastructure/logging/logger';

// ===========================================
// Role Definitions
// ===========================================

export type FirmRole = 'CA_OWNER' | 'CA_ADMIN' | 'CA_MANAGER' | 'CA_STAFF' | 'CLIENT_USER';

export const ROLE_HIERARCHY: Record<FirmRole, number> = {
  CA_OWNER: 100,
  CA_ADMIN: 80,
  CA_MANAGER: 60,
  CA_STAFF: 40,
  CLIENT_USER: 20,
};

// ===========================================
// Permission Definitions
// ===========================================

export type Permission =
  // Firm Management
  | 'FIRM_VIEW'
  | 'FIRM_EDIT'
  | 'FIRM_DELETE'
  | 'FIRM_SETTINGS'
  // Member Management
  | 'MEMBER_VIEW'
  | 'MEMBER_INVITE'
  | 'MEMBER_REMOVE'
  | 'MEMBER_ROLE_CHANGE'
  // Client Management
  | 'CLIENT_VIEW'
  | 'CLIENT_CREATE'
  | 'CLIENT_EDIT'
  | 'CLIENT_DELETE'
  | 'CLIENT_ASSIGN'
  // Compliance Tasks
  | 'TASK_VIEW'
  | 'TASK_CREATE'
  | 'TASK_EDIT'
  | 'TASK_COMPLETE'
  | 'TASK_DELETE'
  | 'TASK_ASSIGN'
  // GST Returns
  | 'GST_VIEW'
  | 'GST_CREATE'
  | 'GST_FILE'
  | 'GST_EDIT'
  // Reconciliation
  | 'RECON_VIEW'
  | 'RECON_RUN'
  | 'RECON_RESOLVE'
  // Notices
  | 'NOTICE_VIEW'
  | 'NOTICE_UPLOAD'
  | 'NOTICE_ANALYZE'
  | 'NOTICE_RESPOND'
  // Documents
  | 'DOCUMENT_VIEW'
  | 'DOCUMENT_UPLOAD'
  | 'DOCUMENT_DELETE'
  // Communications
  | 'COMMUNICATION_VIEW'
  | 'COMMUNICATION_SEND'
  | 'COMMUNICATION_SETTINGS'
  // Billing
  | 'BILLING_VIEW'
  | 'BILLING_MANAGE'
  // Audit
  | 'AUDIT_VIEW'
  | 'AUDIT_EXPORT'
  // Reports
  | 'REPORT_VIEW'
  | 'REPORT_EXPORT'
  // Settings
  | 'SETTINGS_VIEW'
  | 'SETTINGS_EDIT';

// ===========================================
// Role-Permission Mapping
// ===========================================

export const ROLE_PERMISSIONS: Record<FirmRole, Permission[]> = {
  CA_OWNER: [
    // All permissions
    'FIRM_VIEW', 'FIRM_EDIT', 'FIRM_DELETE', 'FIRM_SETTINGS',
    'MEMBER_VIEW', 'MEMBER_INVITE', 'MEMBER_REMOVE', 'MEMBER_ROLE_CHANGE',
    'CLIENT_VIEW', 'CLIENT_CREATE', 'CLIENT_EDIT', 'CLIENT_DELETE', 'CLIENT_ASSIGN',
    'TASK_VIEW', 'TASK_CREATE', 'TASK_EDIT', 'TASK_COMPLETE', 'TASK_DELETE', 'TASK_ASSIGN',
    'GST_VIEW', 'GST_CREATE', 'GST_FILE', 'GST_EDIT',
    'RECON_VIEW', 'RECON_RUN', 'RECON_RESOLVE',
    'NOTICE_VIEW', 'NOTICE_UPLOAD', 'NOTICE_ANALYZE', 'NOTICE_RESPOND',
    'DOCUMENT_VIEW', 'DOCUMENT_UPLOAD', 'DOCUMENT_DELETE',
    'COMMUNICATION_VIEW', 'COMMUNICATION_SEND', 'COMMUNICATION_SETTINGS',
    'BILLING_VIEW', 'BILLING_MANAGE',
    'AUDIT_VIEW', 'AUDIT_EXPORT',
    'REPORT_VIEW', 'REPORT_EXPORT',
    'SETTINGS_VIEW', 'SETTINGS_EDIT',
  ],

  CA_ADMIN: [
    'FIRM_VIEW', 'FIRM_EDIT', 'FIRM_SETTINGS',
    'MEMBER_VIEW', 'MEMBER_INVITE', 'MEMBER_REMOVE', 'MEMBER_ROLE_CHANGE',
    'CLIENT_VIEW', 'CLIENT_CREATE', 'CLIENT_EDIT', 'CLIENT_DELETE', 'CLIENT_ASSIGN',
    'TASK_VIEW', 'TASK_CREATE', 'TASK_EDIT', 'TASK_COMPLETE', 'TASK_DELETE', 'TASK_ASSIGN',
    'GST_VIEW', 'GST_CREATE', 'GST_FILE', 'GST_EDIT',
    'RECON_VIEW', 'RECON_RUN', 'RECON_RESOLVE',
    'NOTICE_VIEW', 'NOTICE_UPLOAD', 'NOTICE_ANALYZE', 'NOTICE_RESPOND',
    'DOCUMENT_VIEW', 'DOCUMENT_UPLOAD', 'DOCUMENT_DELETE',
    'COMMUNICATION_VIEW', 'COMMUNICATION_SEND', 'COMMUNICATION_SETTINGS',
    'BILLING_VIEW',
    'AUDIT_VIEW',
    'REPORT_VIEW', 'REPORT_EXPORT',
    'SETTINGS_VIEW', 'SETTINGS_EDIT',
  ],

  CA_MANAGER: [
    'FIRM_VIEW',
    'MEMBER_VIEW',
    'CLIENT_VIEW', 'CLIENT_CREATE', 'CLIENT_EDIT', 'CLIENT_ASSIGN',
    'TASK_VIEW', 'TASK_CREATE', 'TASK_EDIT', 'TASK_COMPLETE', 'TASK_ASSIGN',
    'GST_VIEW', 'GST_CREATE', 'GST_FILE', 'GST_EDIT',
    'RECON_VIEW', 'RECON_RUN', 'RECON_RESOLVE',
    'NOTICE_VIEW', 'NOTICE_UPLOAD', 'NOTICE_ANALYZE', 'NOTICE_RESPOND',
    'DOCUMENT_VIEW', 'DOCUMENT_UPLOAD',
    'COMMUNICATION_VIEW', 'COMMUNICATION_SEND',
    'REPORT_VIEW',
    'SETTINGS_VIEW',
  ],

  CA_STAFF: [
    'FIRM_VIEW',
    'CLIENT_VIEW', 'CLIENT_EDIT',
    'TASK_VIEW', 'TASK_EDIT', 'TASK_COMPLETE',
    'GST_VIEW', 'GST_CREATE', 'GST_EDIT',
    'RECON_VIEW', 'RECON_RUN',
    'NOTICE_VIEW', 'NOTICE_UPLOAD',
    'DOCUMENT_VIEW', 'DOCUMENT_UPLOAD',
    'COMMUNICATION_VIEW',
    'REPORT_VIEW',
  ],

  CLIENT_USER: [
    'CLIENT_VIEW', // Only their own records
    'TASK_VIEW',
    'GST_VIEW',
    'NOTICE_VIEW',
    'DOCUMENT_VIEW', 'DOCUMENT_UPLOAD',
    'COMMUNICATION_VIEW',
  ],
};

// ===========================================
// Core RBAC Functions
// ===========================================

/**
 * Check if a role has a specific permission
 */
export function can(role: FirmRole, permission: Permission): boolean {
  const permissions = ROLE_PERMISSIONS[role];
  return permissions?.includes(permission) ?? false;
}

/**
 * Check if a role has any of multiple permissions
 */
export function canAny(role: FirmRole, permissions: Permission[]): boolean {
  return permissions.some(p => can(role, p));
}

/**
 * Check if a role has all of multiple permissions
 */
export function canAll(role: FirmRole, permissions: Permission[]): boolean {
  return permissions.every(p => can(role, p));
}

/**
 * Get all permissions for a role
 */
export function getPermissions(role: FirmRole): Permission[] {
  return ROLE_PERMISSIONS[role] || [];
}

/**
 * Get effective permissions for a role (alias for getPermissions)
 */
export function getEffectivePermissions(role: FirmRole): Permission[] {
  return ROLE_PERMISSIONS[role] || [];
}

/**
 * Check if roleA has higher or equal access than roleB
 */
export function hasHigherOrEqualRole(roleA: FirmRole, roleB: FirmRole): boolean {
  return ROLE_HIERARCHY[roleA] >= ROLE_HIERARCHY[roleB];
}

/**
 * Check if roleA has strictly higher access than roleB
 */
export function hasHigherRole(roleA: FirmRole, roleB: FirmRole): boolean {
  return ROLE_HIERARCHY[roleA] > ROLE_HIERARCHY[roleB];
}

// ===========================================
// Permission Enforcement
// ===========================================

export interface PermissionCheckResult {
  allowed: boolean;
  reason?: string;
  requiredRole?: FirmRole;
}

/**
 * Enforce a permission check - throws if not allowed
 */
export function enforcePermission(
  role: FirmRole,
  permission: Permission,
  correlationId?: string
): void {
  const log = logger.child({
    module: 'rbac',
    action: 'ENFORCE_PERMISSION',
    correlationId,
  });

  if (!can(role, permission)) {
    log.warn({ role, permission }, 'Permission denied');
    throw new PermissionDeniedError(role, permission);
  }
}

/**
 * Check permission and return result (doesn't throw)
 */
export function checkPermission(
  role: FirmRole,
  permission: Permission
): PermissionCheckResult {
  const allowed = can(role, permission);
  
  if (!allowed) {
    // Find the minimum role required
    const requiredRole = Object.entries(ROLE_PERMISSIONS).find(([, perms]) =>
      perms.includes(permission)
    )?.[0] as FirmRole | undefined;

    return {
      allowed: false,
      reason: `Role '${role}' does not have '${permission}' permission`,
      requiredRole,
    };
  }

  return { allowed: true };
}

// ===========================================
// Error Classes
// ===========================================

export class PermissionDeniedError extends Error {
  public readonly role: FirmRole;
  public readonly permission: Permission;
  public readonly statusCode = 403;

  constructor(role: FirmRole, permission: Permission) {
    super(`Permission denied: ${role} cannot ${permission}`);
    this.name = 'PermissionDeniedError';
    this.role = role;
    this.permission = permission;
  }
}

// ===========================================
// Role Utilities
// ===========================================

/**
 * Get human-readable role name
 */
export function getRoleDisplayName(role: FirmRole): string {
  const names: Record<FirmRole, string> = {
    CA_OWNER: 'Firm Owner',
    CA_ADMIN: 'Administrator',
    CA_MANAGER: 'Manager',
    CA_STAFF: 'Staff Member',
    CLIENT_USER: 'Client',
  };
  return names[role] || role;
}

/**
 * Get role description
 */
export function getRoleDescription(role: FirmRole): string {
  const descriptions: Record<FirmRole, string> = {
    CA_OWNER: 'Full access to all firm features including billing and audit',
    CA_ADMIN: 'Administrative access to manage team and clients',
    CA_MANAGER: 'Can manage clients, tasks, and team workflow',
    CA_STAFF: 'Can work on assigned clients and tasks',
    CLIENT_USER: 'Can view their own compliance data',
  };
  return descriptions[role] || '';
}

/**
 * Get available roles for assignment (excludes CA_OWNER)
 */
export function getAssignableRoles(assignerRole: FirmRole): FirmRole[] {
  const allRoles: FirmRole[] = ['CA_ADMIN', 'CA_MANAGER', 'CA_STAFF', 'CLIENT_USER'];
  
  // Filter to only roles lower than the assigner
  return allRoles.filter(role => 
    ROLE_HIERARCHY[role] < ROLE_HIERARCHY[assignerRole]
  );
}

// ===========================================
// Resource-Level Access Control
// ===========================================

/**
 * Check if user can access a specific client
 * Handles both role-based and assignment-based access
 */
export async function canAccessClient(
  userId: string,
  clientId: string,
  firmId: string,
  role: FirmRole
): Promise<boolean> {
  // Owners and Admins can access all clients
  if (role === 'CA_OWNER' || role === 'CA_ADMIN') {
    return true;
  }

  // Managers can access all clients too
  if (role === 'CA_MANAGER') {
    return true;
  }

  // Staff and Client users - check assignment
  // This would typically involve a database check
  // Implemented in the calling service
  return false;
}
