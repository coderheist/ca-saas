// ===========================================
// Feature Flag - Compliance Engine Module
// ===========================================

/**
 * Check if compliance engine module is enabled
 * Allows disabling the entire module without code changes
 */
export function isComplianceEngineEnabled(): boolean {
  return process.env.FEATURE_COMPLIANCE_ENGINE !== 'false';
}

/**
 * Check if auto-generation of tasks is enabled
 */
export function isAutoTaskGenerationEnabled(): boolean {
  if (!isComplianceEngineEnabled()) {
    return false;
  }
  return process.env.FEATURE_AUTO_TASK_GENERATION !== 'false';
}

/**
 * Check if the daily cron job for overdue checks is enabled
 */
export function isDailyOverdueCheckEnabled(): boolean {
  if (!isComplianceEngineEnabled()) {
    return false;
  }
  return process.env.FEATURE_DAILY_OVERDUE_CHECK !== 'false';
}
