// ===========================================
// Import Module - RBAC Policy
// ===========================================
// Authorization rules for bulk import operations
// ===========================================

import { logger } from '@/infrastructure/logging/logger';

// User roles (matching auth-middleware.ts)
type Role = 'CA_OWNER' | 'CA_PARTNER' | 'CA_STAFF' | 'BUSINESS_CLIENT';

// Legacy role mapping for internal use
type InternalRole = 'OWNER' | 'ADMIN' | 'MANAGER' | 'STAFF' | 'VIEWER';

// Map firm roles to internal roles for policy evaluation
function mapRole(role: Role | string): InternalRole {
  switch (role) {
    case 'CA_OWNER':
      return 'OWNER';
    case 'CA_PARTNER':
      return 'ADMIN';
    case 'CA_STAFF':
      return 'MANAGER';
    case 'BUSINESS_CLIENT':
      return 'VIEWER';
    default:
      return 'VIEWER';
  }
}

// Import-specific permissions
const IMPORT_PERMISSIONS = {
  // Client bulk import - creates new clients
  CLIENT_BULK_IMPORT: {
    upload: ['OWNER', 'ADMIN', 'MANAGER'],
    preview: ['OWNER', 'ADMIN', 'MANAGER'],
    confirm: ['OWNER', 'ADMIN'], // Only senior roles can confirm bulk creates
    cancel: ['OWNER', 'ADMIN', 'MANAGER'],
    view: ['OWNER', 'ADMIN', 'MANAGER', 'STAFF'],
    downloadErrors: ['OWNER', 'ADMIN', 'MANAGER'],
  },
  
  // Compliance status update - updates existing records
  COMPLIANCE_STATUS_UPDATE: {
    upload: ['OWNER', 'ADMIN', 'MANAGER', 'STAFF'],
    preview: ['OWNER', 'ADMIN', 'MANAGER', 'STAFF'],
    confirm: ['OWNER', 'ADMIN', 'MANAGER'], // Staff can upload but not confirm
    cancel: ['OWNER', 'ADMIN', 'MANAGER', 'STAFF'],
    view: ['OWNER', 'ADMIN', 'MANAGER', 'STAFF'],
    downloadErrors: ['OWNER', 'ADMIN', 'MANAGER', 'STAFF'],
  },
} as const;

type ImportType = keyof typeof IMPORT_PERMISSIONS;
type ImportAction = keyof typeof IMPORT_PERMISSIONS[ImportType];

export interface ImportActor {
  userId: string;
  firmId: string;
  role: Role | string;
}

export interface ImportJobContext {
  jobId?: string;
  firmId: string;
  uploadedById?: string;
}

/**
 * Check if user can perform an import action
 */
export function canPerformImportAction(
  actor: ImportActor,
  importType: ImportType,
  action: ImportAction
): boolean {
  // Firm isolation - must be in same firm
  // (This check is handled at service level, but we log here)
  
  const allowedRoles = IMPORT_PERMISSIONS[importType]?.[action];
  
  if (!allowedRoles) {
    logger.warn({ actor, importType, action }, 'Unknown import permission check');
    return false;
  }
  
  // Map the role to internal role format
  const internalRole = mapRole(actor.role as Role);
  const hasPermission = (allowedRoles as readonly string[]).includes(internalRole);
  
  if (!hasPermission) {
    logger.info(
      { userId: actor.userId, firmId: actor.firmId, role: actor.role, importType, action },
      'Import action denied - insufficient role'
    );
  }
  
  return hasPermission;
}

/**
 * Check if user can access a specific import job
 */
export function canAccessImportJob(
  actor: ImportActor,
  job: ImportJobContext
): boolean {
  // Must be in same firm
  if (actor.firmId !== job.firmId) {
    logger.warn(
      { actorFirmId: actor.firmId, jobFirmId: job.firmId },
      'Cross-firm import access denied'
    );
    return false;
  }
  
  // Map role and check - Viewers can't access import jobs
  const internalRole = mapRole(actor.role as Role);
  if (internalRole === 'VIEWER') {
    return false;
  }
  
  return true;
}

/**
 * Check if user can cancel an import job
 * Users can cancel their own uploads, or admins can cancel any
 */
export function canCancelImportJob(
  actor: ImportActor,
  job: ImportJobContext
): boolean {
  if (!canAccessImportJob(actor, job)) {
    return false;
  }
  
  // Map role for checking
  const internalRole = mapRole(actor.role as Role);
  
  // Owner/Admin can cancel any job
  if (['OWNER', 'ADMIN'].includes(internalRole)) {
    return true;
  }
  
  // Others can only cancel their own uploads
  return job.uploadedById === actor.userId;
}

/**
 * Validate import action and throw if unauthorized
 */
export function assertCanPerformImportAction(
  actor: ImportActor,
  importType: ImportType,
  action: ImportAction
): void {
  if (!canPerformImportAction(actor, importType, action)) {
    throw new ImportUnauthorizedError(
      `User does not have permission to ${action} ${importType}`
    );
  }
}

/**
 * Get all allowed import actions for a user
 */
export function getAllowedImportActions(
  actor: ImportActor,
  importType: ImportType
): ImportAction[] {
  const actions = Object.keys(IMPORT_PERMISSIONS[importType]) as ImportAction[];
  return actions.filter(action => canPerformImportAction(actor, importType, action));
}

/**
 * Check if user can perform any import operations
 */
export function canAccessImports(role: Role | string): boolean {
  const internalRole = mapRole(role as Role);
  return internalRole !== 'VIEWER';
}

// ===========================================
// Custom Errors
// ===========================================

export class ImportUnauthorizedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImportUnauthorizedError';
  }
}

// ===========================================
// Audit Integration
// ===========================================

export interface ImportAuditEvent {
  action: 'IMPORT_UPLOADED' | 'IMPORT_VALIDATED' | 'IMPORT_CONFIRMED' | 'IMPORT_COMPLETED' | 'IMPORT_CANCELLED' | 'IMPORT_FAILED';
  actor: ImportActor;
  jobId: string;
  importType: ImportType;
  metadata?: Record<string, unknown>;
}

/**
 * Generate audit metadata for import actions
 */
export function buildImportAuditMetadata(
  event: ImportAuditEvent
): Record<string, unknown> {
  return {
    action: event.action,
    userId: event.actor.userId,
    firmId: event.actor.firmId,
    role: event.actor.role,
    jobId: event.jobId,
    importType: event.importType,
    ...event.metadata,
    timestamp: new Date().toISOString(),
  };
}
