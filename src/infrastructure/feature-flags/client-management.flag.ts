// ===========================================
// Feature Flag - Client Management Module
// ===========================================

/**
 * Check if client management module is enabled
 * Allows disabling the entire module without code changes
 */
export function isClientManagementEnabled(): boolean {
  return process.env.FEATURE_CLIENT_MANAGEMENT !== 'false';
}

/**
 * Check if client portal feature is enabled
 * Client portal allows business clients to log in and view their data
 */
export function isClientPortalEnabled(): boolean {
  if (!isClientManagementEnabled()) {
    return false;
  }
  return process.env.FEATURE_CLIENT_PORTAL === 'true';
}
