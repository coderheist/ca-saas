// ===========================================
// Feature Flag - Dashboard Module
// ===========================================
// Kill switch for the dashboard
// Use to disable during maintenance or issues
// ===========================================

/**
 * Check if dashboard is enabled
 * 
 * Disable if:
 * - Data aggregation is broken
 * - Performance issues detected
 * - Dependent module is down
 * 
 * Set FEATURE_DASHBOARD=false to disable
 */
export function isDashboardEnabled(): boolean {
  return process.env.FEATURE_DASHBOARD !== 'false';
}

/**
 * Check if priorities panel is enabled
 * Can disable just the risk computation if needed
 */
export function isPrioritiesEnabled(): boolean {
  if (!isDashboardEnabled()) {
    return false;
  }
  return process.env.FEATURE_DASHBOARD_PRIORITIES !== 'false';
}

/**
 * Check if staff workload panel is enabled
 */
export function isStaffWorkloadEnabled(): boolean {
  if (!isDashboardEnabled()) {
    return false;
  }
  return process.env.FEATURE_DASHBOARD_STAFF_LOAD !== 'false';
}

/**
 * Check if reconciliation warnings panel is enabled
 */
export function isReconciliationWarningsEnabled(): boolean {
  if (!isDashboardEnabled()) {
    return false;
  }
  return process.env.FEATURE_DASHBOARD_RECON_WARNINGS !== 'false';
}

/**
 * Check if GST status snapshot is enabled
 */
export function isGSTStatusEnabled(): boolean {
  if (!isDashboardEnabled()) {
    return false;
  }
  return process.env.FEATURE_DASHBOARD_GST_STATUS !== 'false';
}

/**
 * Get the maximum number of priority items to show
 * Default: 20
 */
export function getMaxPriorityItems(): number {
  const max = parseInt(process.env.DASHBOARD_MAX_PRIORITIES || '20', 10);
  return isNaN(max) ? 20 : Math.min(max, 50);
}

/**
 * Get the dashboard cache TTL in seconds
 * Default: 60 seconds (1 minute)
 */
export function getDashboardCacheTTL(): number {
  const ttl = parseInt(process.env.DASHBOARD_CACHE_TTL || '60', 10);
  return isNaN(ttl) ? 60 : ttl;
}

/**
 * Check if dashboard caching is enabled
 */
export function isDashboardCacheEnabled(): boolean {
  return process.env.DASHBOARD_CACHE_ENABLED === 'true';
}

/**
 * Get maintenance message if dashboard is disabled
 */
export function getDashboardMaintenanceMessage(): string {
  return (
    process.env.DASHBOARD_MAINTENANCE_MESSAGE ||
    'Dashboard is temporarily unavailable. Please try again later.'
  );
}

/**
 * Check all feature flags and return status object
 */
export function getDashboardFeatureStatus() {
  return {
    dashboard: isDashboardEnabled(),
    priorities: isPrioritiesEnabled(),
    staffWorkload: isStaffWorkloadEnabled(),
    reconciliationWarnings: isReconciliationWarningsEnabled(),
    gstStatus: isGSTStatusEnabled(),
    caching: isDashboardCacheEnabled(),
    maxPriorities: getMaxPriorityItems(),
    cacheTTL: getDashboardCacheTTL(),
  };
}
