// ===========================================
// Audit Domain - Policy
// ===========================================
// Access control and retention policies for audit logs
// ===========================================

import { AuditAction, AuditEntityType } from './audit.types';

// ===========================================
// Access Control
// ===========================================

type Role = 'CA_OWNER' | 'CA_ADMIN' | 'CA_MANAGER' | 'CA_STAFF' | 'CLIENT_USER';

/**
 * Check if a role can view audit logs
 */
export function canViewAuditLogs(role: Role): boolean {
  // Only CA_OWNER and CA_ADMIN can view audit logs
  return role === 'CA_OWNER' || role === 'CA_ADMIN';
}

/**
 * Check if a role can export audit logs
 */
export function canExportAuditLogs(role: Role): boolean {
  // Only CA_OWNER can export audit logs
  return role === 'CA_OWNER';
}

/**
 * Check if a role can view detailed metadata
 */
export function canViewAuditMetadata(role: Role): boolean {
  return role === 'CA_OWNER' || role === 'CA_ADMIN';
}

// ===========================================
// Action Categorization
// ===========================================

export type AuditSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

/**
 * Get severity level for an action
 */
export function getActionSeverity(action: AuditAction): AuditSeverity {
  const criticalActions: AuditAction[] = [
    'CLIENT_DELETED',
    'MEMBER_REMOVED',
    'SUBSCRIPTION_CANCELLED',
    'API_KEY_REVOKED',
    'ACCESS_DENIED',
    'SUSPICIOUS_ACTIVITY',
    'PAYMENT_FAILED',
  ];

  const warningActions: AuditAction[] = [
    'PASSWORD_CHANGED',
    'MEMBER_ROLE_CHANGED',
    'FIRM_SETTINGS_CHANGED',
    'RATE_LIMIT_HIT',
    'TASK_REOPENED',
  ];

  if (criticalActions.includes(action)) return 'CRITICAL';
  if (warningActions.includes(action)) return 'WARNING';
  return 'INFO';
}

/**
 * Get action category for grouping
 */
export function getActionCategory(action: AuditAction): string {
  if (action.startsWith('USER_') || action === 'PASSWORD_CHANGED') return 'Authentication';
  if (action.startsWith('FIRM_')) return 'Firm';
  if (action.startsWith('MEMBER_')) return 'Team';
  if (action.startsWith('CLIENT_')) return 'Clients';
  if (action.startsWith('TASK_')) return 'Compliance';
  if (action.startsWith('GST_')) return 'GST';
  if (action.startsWith('RECON_')) return 'Reconciliation';
  if (action.startsWith('NOTICE_')) return 'Notices';
  if (action.startsWith('DOCUMENT_')) return 'Documents';
  if (action.startsWith('COMMUNICATION_') || action === 'REMINDER_TRIGGERED') return 'Communications';
  if (action.startsWith('SUBSCRIPTION_') || action.startsWith('PAYMENT_')) return 'Billing';
  if (action.startsWith('API_KEY_') || action.startsWith('SETTINGS_') || action === 'EXPORT_REQUESTED') return 'Settings';
  return 'Security';
}

// ===========================================
// Retention & Compliance
// ===========================================

/**
 * Audit log retention periods (in days)
 * Per-plan configuration
 */
export const RETENTION_PERIODS = {
  FREE: 30,
  STARTER: 90,
  PROFESSIONAL: 365,
  ENTERPRISE: 2555, // 7 years for compliance
};

/**
 * Get retention period for a plan
 */
export function getRetentionPeriod(plan: keyof typeof RETENTION_PERIODS): number {
  return RETENTION_PERIODS[plan] || RETENTION_PERIODS.FREE;
}

/**
 * Check if an audit action should trigger alerts
 */
export function shouldTriggerAlert(action: AuditAction): boolean {
  const alertActions: AuditAction[] = [
    'ACCESS_DENIED',
    'SUSPICIOUS_ACTIVITY',
    'PAYMENT_FAILED',
    'SUBSCRIPTION_CANCELLED',
    'CLIENT_DELETED',
  ];
  return alertActions.includes(action);
}

// ===========================================
// Filtering Rules
// ===========================================

/**
 * Actions that are always logged regardless of settings
 */
export const MANDATORY_ACTIONS: AuditAction[] = [
  'USER_LOGIN',
  'USER_LOGOUT',
  'CLIENT_CREATED',
  'CLIENT_DELETED',
  'TASK_COMPLETED',
  'GST_RETURN_FILED',
  'PAYMENT_RECEIVED',
  'PAYMENT_FAILED',
  'ACCESS_DENIED',
  'SUSPICIOUS_ACTIVITY',
];

/**
 * Check if an action must always be logged
 */
export function isMandatoryAction(action: AuditAction): boolean {
  return MANDATORY_ACTIONS.includes(action);
}

/**
 * Entity types that require full audit trail
 */
export const COMPLIANCE_ENTITIES: AuditEntityType[] = [
  'CLIENT',
  'GST_RETURN',
  'RECONCILIATION',
  'NOTICE',
  'PAYMENT',
];

/**
 * Check if entity requires compliance-level auditing
 */
export function isComplianceEntity(entityType: AuditEntityType): boolean {
  return COMPLIANCE_ENTITIES.includes(entityType);
}

// ===========================================
// Rate Limiting for Audit Queries
// ===========================================

/**
 * Query rate limits per role (queries per hour)
 */
export const QUERY_RATE_LIMITS: Record<Role, number> = {
  CA_OWNER: 1000,
  CA_ADMIN: 500,
  CA_MANAGER: 100,
  CA_STAFF: 50,
  CLIENT_USER: 0, // No access
};

/**
 * Get query rate limit for a role
 */
export function getQueryRateLimit(role: Role): number {
  return QUERY_RATE_LIMITS[role] || 0;
}

// ===========================================
// Audit Trail Completeness
// ===========================================

/**
 * Actions that should have entity ID
 */
export function requiresEntityId(action: AuditAction): boolean {
  const systemActions: AuditAction[] = [
    'USER_LOGIN',
    'USER_LOGOUT',
    'ACCESS_DENIED',
    'RATE_LIMIT_HIT',
    'SUSPICIOUS_ACTIVITY',
  ];
  return !systemActions.includes(action);
}

/**
 * Actions that should have metadata
 */
export function requiresMetadata(action: AuditAction): boolean {
  const metadataActions: AuditAction[] = [
    'CLIENT_UPDATED',
    'TASK_UPDATED',
    'MEMBER_ROLE_CHANGED',
    'SUBSCRIPTION_CHANGED',
    'FIRM_SETTINGS_CHANGED',
    'GST_RETURN_UPDATED',
  ];
  return metadataActions.includes(action);
}
