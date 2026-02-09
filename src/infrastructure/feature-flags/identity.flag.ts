// ===========================================
// Infrastructure - Feature Flags
// ===========================================
// Identity module feature flag
// ===========================================

import { logger } from '@/infrastructure/logging/logger';

/**
 * Check if the identity module is enabled
 * 
 * This allows instant production shutdown if needed
 */
export function isIdentityModuleEnabled(): boolean {
  const enabled = process.env.FEATURE_IDENTITY_MODULE !== 'false';
  
  if (!enabled) {
    logger.warn({ module: 'identity' }, 'Identity module is disabled via feature flag');
  }
  
  return enabled;
}

/**
 * Check if Google OAuth is enabled
 */
export function isGoogleAuthEnabled(): boolean {
  const hasClientId = !!process.env.GOOGLE_CLIENT_ID;
  const hasClientSecret = !!process.env.GOOGLE_CLIENT_SECRET;
  return hasClientId && hasClientSecret;
}

/**
 * Check if email invitations are enabled
 */
export function isEmailInvitationsEnabled(): boolean {
  return process.env.FEATURE_EMAIL_INVITATIONS === 'true';
}

/**
 * Feature flag status response
 */
export interface FeatureFlagStatus {
  identityModule: boolean;
  googleAuth: boolean;
  emailInvitations: boolean;
}

/**
 * Get all identity-related feature flag statuses
 */
export function getIdentityFeatureFlags(): FeatureFlagStatus {
  return {
    identityModule: isIdentityModuleEnabled(),
    googleAuth: isGoogleAuthEnabled(),
    emailInvitations: isEmailInvitationsEnabled(),
  };
}
