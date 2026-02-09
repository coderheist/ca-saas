// ===========================================
// Feature Flag - Security Module
// ===========================================
// Kill switches for security features
// Be careful - disabling may reduce security
// ===========================================

/**
 * Check if rate limiting is enabled
 * 
 * CAUTION: Disabling this opens the system to abuse
 * Only disable for debugging or testing
 * 
 * Set FEATURE_RATE_LIMIT=false to disable
 */
export function isRateLimitEnabled(): boolean {
  return process.env.FEATURE_RATE_LIMIT !== 'false';
}

/**
 * Check if RBAC enforcement is enabled
 * 
 * CAUTION: Disabling bypasses permission checks
 * Only disable for debugging
 */
export function isRbacEnabled(): boolean {
  return process.env.FEATURE_RBAC !== 'false';
}

/**
 * Check if firm isolation enforcement is enabled
 * 
 * CRITICAL: Never disable in production
 * Disabling allows cross-tenant data access
 */
export function isFirmIsolationEnabled(): boolean {
  return process.env.FEATURE_FIRM_ISOLATION !== 'false';
}

/**
 * Check if suspicious activity detection is enabled
 */
export function isSuspiciousActivityDetectionEnabled(): boolean {
  if (!isRateLimitEnabled()) {
    return false;
  }
  return process.env.FEATURE_SUSPICIOUS_DETECTION !== 'false';
}

/**
 * Check if IP blocking is enabled
 */
export function isIpBlockingEnabled(): boolean {
  return process.env.FEATURE_IP_BLOCKING !== 'false';
}

/**
 * Check if session validation is strict
 * Strict mode validates session on every request
 */
export function isStrictSessionValidation(): boolean {
  return process.env.FEATURE_STRICT_SESSION === 'true';
}

/**
 * Check if password policy enforcement is enabled
 */
export function isPasswordPolicyEnabled(): boolean {
  return process.env.FEATURE_PASSWORD_POLICY !== 'false';
}

/**
 * Get minimum password length
 */
export function getMinPasswordLength(): number {
  const min = process.env.MIN_PASSWORD_LENGTH;
  return min ? parseInt(min, 10) : 8;
}

/**
 * Check if 2FA is available
 */
export function isTwoFactorAuthAvailable(): boolean {
  return process.env.FEATURE_2FA === 'true'; // Opt-in
}

/**
 * Check if API key authentication is enabled
 */
export function isApiKeyAuthEnabled(): boolean {
  return process.env.FEATURE_API_KEY_AUTH === 'true'; // Opt-in
}

/**
 * Get max failed login attempts before lockout
 */
export function getMaxLoginAttempts(): number {
  const max = process.env.MAX_LOGIN_ATTEMPTS;
  return max ? parseInt(max, 10) : 5;
}

/**
 * Get lockout duration in minutes
 */
export function getLockoutDurationMinutes(): number {
  const duration = process.env.LOCKOUT_DURATION_MINUTES;
  return duration ? parseInt(duration, 10) : 15;
}

/**
 * Check if security headers are enforced
 */
export function isSecurityHeadersEnabled(): boolean {
  return process.env.FEATURE_SECURITY_HEADERS !== 'false';
}

/**
 * Check if CORS strict mode is enabled
 */
export function isCorsStrictMode(): boolean {
  return process.env.CORS_STRICT_MODE !== 'false';
}

/**
 * Check if request signing validation is enabled
 * For webhook verification
 */
export function isRequestSigningEnabled(): boolean {
  return process.env.FEATURE_REQUEST_SIGNING !== 'false';
}

/**
 * Check if debug mode is enabled
 * NEVER enable in production
 */
export function isSecurityDebugMode(): boolean {
  if (process.env.NODE_ENV === 'production') {
    return false; // Force off in production
  }
  return process.env.SECURITY_DEBUG === 'true';
}
