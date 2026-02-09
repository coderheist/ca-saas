// ===========================================
// Audit Domain - Public API
// ===========================================

// Types
export * from './audit.types';

// Service functions
export {
  recordAudit,
  recordAuditWithContext,
  listAuditLogs,
  getAuditLog,
  getEntityAuditTrail,
  getUserActivity,
  auditClientAction,
  auditTaskAction,
  auditSecurityEvent,
} from './audit.service';

// Policy functions
export {
  canViewAuditLogs,
  canExportAuditLogs,
  canViewAuditMetadata,
  getActionSeverity,
  getActionCategory,
  getRetentionPeriod,
  shouldTriggerAlert,
  isMandatoryAction,
  isComplianceEntity,
  getQueryRateLimit,
  requiresEntityId,
  requiresMetadata,
  RETENTION_PERIODS,
  MANDATORY_ACTIONS,
  COMPLIANCE_ENTITIES,
  QUERY_RATE_LIMITS,
} from './audit.policy';
