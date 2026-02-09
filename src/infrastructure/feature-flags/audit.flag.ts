// ===========================================
// Feature Flag - Audit Module
// ===========================================
// Kill switch for audit logging and viewing
// Use to disable during performance issues
// ===========================================

/**
 * Check if audit logging is enabled
 * 
 * Disable if:
 * - Database is under heavy load
 * - Audit table is too large
 * - Debugging requires clean logs
 * 
 * Set FEATURE_AUDIT=false to disable
 */
export function isAuditEnabled(): boolean {
  return process.env.FEATURE_AUDIT !== 'false';
}

/**
 * Check if audit log viewing is enabled
 * Can disable UI while keeping logging active
 */
export function isAuditViewEnabled(): boolean {
  if (!isAuditEnabled()) {
    return false;
  }
  return process.env.FEATURE_AUDIT_VIEW !== 'false';
}

/**
 * Check if audit export is enabled
 * Disable if export is causing performance issues
 */
export function isAuditExportEnabled(): boolean {
  if (!isAuditViewEnabled()) {
    return false;
  }
  return process.env.FEATURE_AUDIT_EXPORT !== 'false';
}

/**
 * Check if entity audit trails are enabled
 * The per-entity history view
 */
export function isEntityAuditTrailEnabled(): boolean {
  if (!isAuditEnabled()) {
    return false;
  }
  return process.env.FEATURE_AUDIT_ENTITY_TRAIL !== 'false';
}

/**
 * Check if user activity view is enabled
 * The per-user activity report
 */
export function isUserActivityEnabled(): boolean {
  if (!isAuditEnabled()) {
    return false;
  }
  return process.env.FEATURE_AUDIT_USER_ACTIVITY !== 'false';
}

/**
 * Check if security events panel is enabled
 * Dedicated security event monitoring
 */
export function isSecurityEventsEnabled(): boolean {
  if (!isAuditEnabled()) {
    return false;
  }
  return process.env.FEATURE_AUDIT_SECURITY_EVENTS !== 'false';
}

/**
 * Check if real-time audit streaming is enabled
 * Live updates for audit log view
 */
export function isRealTimeAuditEnabled(): boolean {
  if (!isAuditViewEnabled()) {
    return false;
  }
  return process.env.FEATURE_AUDIT_REALTIME === 'true'; // Opt-in
}

/**
 * Get audit retention days based on plan
 * Returns default if flag is disabled
 */
export function getAuditRetentionDays(plan: string): number {
  const defaults: Record<string, number> = {
    FREE: 30,
    STARTER: 90,
    PROFESSIONAL: 365,
    ENTERPRISE: 2555, // 7 years
  };
  
  // Allow override via env
  const override = process.env.AUDIT_RETENTION_DAYS;
  if (override) {
    return parseInt(override, 10);
  }
  
  return defaults[plan] || 30;
}

/**
 * Check if detailed metadata logging is enabled
 * When disabled, logs only basic info to reduce storage
 */
export function isDetailedAuditMetadataEnabled(): boolean {
  if (!isAuditEnabled()) {
    return false;
  }
  return process.env.FEATURE_AUDIT_DETAILED_METADATA !== 'false';
}

/**
 * Get max audit logs per page for performance tuning
 */
export function getMaxAuditLogsPerPage(): number {
  const max = process.env.AUDIT_MAX_PAGE_SIZE;
  if (max) {
    return Math.min(parseInt(max, 10), 500);
  }
  return 100;
}

/**
 * Check if audit log search is enabled
 * Full-text search can be expensive
 */
export function isAuditSearchEnabled(): boolean {
  if (!isAuditViewEnabled()) {
    return false;
  }
  return process.env.FEATURE_AUDIT_SEARCH !== 'false';
}
