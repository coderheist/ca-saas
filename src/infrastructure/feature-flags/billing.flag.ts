// ===========================================
// Feature Flags - Billing Module
// ===========================================

import { logger } from '@/infrastructure/logging/logger';

// ===========================================
// Flag Functions
// ===========================================

/**
 * Check if billing module is enabled
 */
export function isBillingModuleEnabled(): boolean {
  const enabled = process.env.FEATURE_BILLING_MODULE !== 'false';
  
  if (!enabled) {
    logger.warn({ module: 'billing' }, 'Billing module is disabled via feature flag');
  }
  
  return enabled;
}

/**
 * Check if paid subscriptions are enabled
 */
export function isSubscriptionsEnabled(): boolean {
  return process.env.FEATURE_SUBSCRIPTIONS !== 'false';
}

/**
 * Check if free trial is enabled
 */
export function isFreeTrialEnabled(): boolean {
  return process.env.FEATURE_FREE_TRIAL !== 'false';
}

/**
 * Get trial duration in days
 */
export function getTrialDurationDays(): number {
  const value = process.env.TRIAL_DURATION_DAYS;
  return value ? parseInt(value, 10) : 14;
}

/**
 * Check if feature gating is enabled
 */
export function isFeatureGatingEnabled(): boolean {
  return process.env.FEATURE_GATING !== 'false';
}

/**
 * Check if usage tracking is enabled
 */
export function isUsageTrackingEnabled(): boolean {
  return process.env.FEATURE_USAGE_TRACKING !== 'false';
}

/**
 * Check if Razorpay is enabled
 */
export function isRazorpayEnabled(): boolean {
  const hasKeyId = !!process.env.RAZORPAY_KEY_ID;
  const hasKeySecret = !!process.env.RAZORPAY_KEY_SECRET;
  return hasKeyId && hasKeySecret && process.env.FEATURE_RAZORPAY === 'true';
}

/**
 * Check if yearly discount is enabled
 */
export function isYearlyDiscountEnabled(): boolean {
  return process.env.FEATURE_YEARLY_DISCOUNT !== 'false';
}

/**
 * Get yearly discount percentage
 */
export function getYearlyDiscountPercent(): number {
  if (!isYearlyDiscountEnabled()) {
    return 0;
  }
  const value = process.env.YEARLY_DISCOUNT_PERCENT;
  return value ? parseInt(value, 10) : 17;
}

// ===========================================
// Helper Functions
// ===========================================

/**
 * Get all billing feature flag statuses
 */
export interface BillingFeatureFlagStatus {
  billingModule: boolean;
  subscriptions: boolean;
  freeTrial: boolean;
  trialDurationDays: number;
  featureGating: boolean;
  usageTracking: boolean;
  razorpay: boolean;
  yearlyDiscount: boolean;
  yearlyDiscountPercent: number;
}

export function getBillingFeatureFlags(): BillingFeatureFlagStatus {
  return {
    billingModule: isBillingModuleEnabled(),
    subscriptions: isSubscriptionsEnabled(),
    freeTrial: isFreeTrialEnabled(),
    trialDurationDays: getTrialDurationDays(),
    featureGating: isFeatureGatingEnabled(),
    usageTracking: isUsageTrackingEnabled(),
    razorpay: isRazorpayEnabled(),
    yearlyDiscount: isYearlyDiscountEnabled(),
    yearlyDiscountPercent: getYearlyDiscountPercent(),
  };
}
