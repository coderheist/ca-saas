// ===========================================
// Billing Domain - Public API
// ===========================================

// Types
export * from './billing.types';

// Plan definitions
export {
  PLAN_DEFINITIONS,
  getPlanDefinition,
  getPlanLimits,
  getPlanFeatures,
  getUpgradePlan,
} from './plan.definitions';

// Feature gating
export {
  checkFeature,
  canCreateClient,
  canUseAI,
  canRunReconciliation,
  type Feature,
} from './feature-gate.service';

// Subscription management
export {
  createSubscription,
  getSubscription,
  changeSubscription,
  cancelSubscription,
  reactivateSubscription,
  recordPayment,
  handlePaymentFailure,
  incrementAICredits,
  resetAICredits,
} from './subscription.service';

// Usage tracking
export {
  trackUsage,
  getUsageSummary,
  getUsageReport,
  checkApproachingLimits,
  aggregateDailyUsage,
} from './usage.tracker';
