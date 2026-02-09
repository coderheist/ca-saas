// ===========================================
// Infrastructure - Security Module
// ===========================================
// Centralized security exports
// ===========================================

// RBAC - Role-Based Access Control
export {
  type FirmRole,
  type Permission,
  type PermissionCheckResult,
  ROLE_HIERARCHY,
  ROLE_PERMISSIONS,
  can,
  canAny,
  canAll,
  enforcePermission,
  checkPermission,
  hasHigherRole,
  hasHigherOrEqualRole,
  getEffectivePermissions,
  PermissionDeniedError,
} from './rbac';

// Firm Isolation
export {
  type IsolationContext,
  type IsolatedQuery,
  withFirmIsolation,
  isolatedWhere,
  validateFirmOwnership,
  extractFirmContext,
  createIsolationViolationResponse,
  reportIsolationViolation,
  createFindQuery,
  createUpdateQuery,
  createSoftDeleteQuery,
  detectCrossFirmAccess,
  sanitizeRequestBody,
  ISOLATED_TABLES,
  requiresFirmIsolation,
} from './firm-isolation';

// Rate Limiting
export {
  type RateLimitConfig,
  type RateLimitResult,
  type RateLimitState,
  type RateLimitType,
  RATE_LIMITS,
  checkRateLimit,
  checkFirmRateLimit,
  checkUserRateLimit,
  checkIpRateLimit,
  createRateLimitResponse,
  addRateLimitHeaders,
  createRateLimiter,
  rateLimiters,
  resetRateLimit,
  resetFirmRateLimits,
  getRateLimitStatus,
  getFirmRateLimitStatus,
} from './rate-limit';
