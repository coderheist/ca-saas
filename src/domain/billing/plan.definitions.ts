// ===========================================
// Billing Domain - Plan Definitions
// ===========================================
// Single source of truth for plan features & limits
// ===========================================

import { SubscriptionPlan, PlanDefinition, PlanLimits, PlanFeatures, PlanPricing } from './billing.types';

// ===========================================
// Plan Configurations
// ===========================================

export const PLAN_DEFINITIONS: Record<SubscriptionPlan, PlanDefinition> = {
  FREE: {
    plan: 'FREE',
    name: 'Free Trial',
    displayName: 'Free Trial',
    description: 'Get started with basic compliance management',
    monthlyPrice: 0,
    yearlyPrice: 0,
    pricing: { monthly: 0, yearly: 0 },
    limits: {
      clientsLimit: 3,
      aiCreditsLimit: 5,
      storageLimitMb: 100,
      membersLimit: 1,
      reconRunsLimit: 2,
    },
    features: {
      aiNoticeAnalysis: true, // Limited
      gstReconciliation: true, // Limited
      clientPortal: false,
      customBranding: false,
      prioritySupport: false,
      apiAccess: false,
      advancedReports: false,
      auditLogs: false,
    },
    sortOrder: 0,
  },
  
  STARTER: {
    plan: 'STARTER',
    name: 'Starter',
    displayName: 'Starter',
    description: 'Perfect for solo CAs and small practices',
    monthlyPrice: 999,
    yearlyPrice: 9990, // 2 months free
    pricing: { monthly: 999, yearly: 9990 },
    limits: {
      clientsLimit: 15,
      aiCreditsLimit: 50,
      storageLimitMb: 1024, // 1GB
      membersLimit: 2,
      reconRunsLimit: 10,
    },
    features: {
      aiNoticeAnalysis: true,
      gstReconciliation: true,
      clientPortal: false,
      customBranding: false,
      prioritySupport: false,
      apiAccess: false,
      advancedReports: false,
      auditLogs: true,
    },
    sortOrder: 1,
  },
  
  PROFESSIONAL: {
    plan: 'PROFESSIONAL',
    name: 'Professional',
    displayName: 'Professional',
    description: 'For growing CA firms with multiple staff',
    monthlyPrice: 2999,
    yearlyPrice: 29990, // 2 months free
    pricing: { monthly: 2999, yearly: 29990 },
    limits: {
      clientsLimit: 50,
      aiCreditsLimit: 200,
      storageLimitMb: 5120, // 5GB
      membersLimit: 5,
      reconRunsLimit: 50,
    },
    features: {
      aiNoticeAnalysis: true,
      gstReconciliation: true,
      clientPortal: true,
      customBranding: true,
      prioritySupport: true,
      apiAccess: false,
      advancedReports: true,
      auditLogs: true,
    },
    sortOrder: 2,
  },
  
  ENTERPRISE: {
    plan: 'ENTERPRISE',
    name: 'Enterprise',
    displayName: 'Enterprise',
    description: 'For large firms with unlimited needs',
    monthlyPrice: 5999,
    yearlyPrice: 59990, // 2 months free
    pricing: { monthly: 5999, yearly: 59990 },
    limits: {
      clientsLimit: 9999, // Effectively unlimited
      aiCreditsLimit: 1000,
      storageLimitMb: 51200, // 50GB
      membersLimit: 50,
      reconRunsLimit: 500,
    },
    features: {
      aiNoticeAnalysis: true,
      gstReconciliation: true,
      clientPortal: true,
      customBranding: true,
      prioritySupport: true,
      apiAccess: true,
      advancedReports: true,
      auditLogs: true,
    },
    sortOrder: 3,
  },
};

// ===========================================
// Helper Functions
// ===========================================

/**
 * Get plan definition by plan type
 */
export function getPlanDefinition(plan: SubscriptionPlan): PlanDefinition {
  return PLAN_DEFINITIONS[plan];
}

/**
 * Get limits for a plan
 */
export function getPlanLimits(plan: SubscriptionPlan): PlanLimits {
  return PLAN_DEFINITIONS[plan].limits;
}

/**
 * Get features for a plan
 */
export function getPlanFeatures(plan: SubscriptionPlan): PlanFeatures {
  return PLAN_DEFINITIONS[plan].features;
}

/**
 * Get all available plans for display
 */
export function getAvailablePlans(): PlanDefinition[] {
  return Object.values(PLAN_DEFINITIONS)
    .filter(p => p.plan !== 'FREE') // Hide free plan from upgrade options
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * Check if plan A is higher than plan B
 */
export function isPlanHigher(planA: SubscriptionPlan, planB: SubscriptionPlan): boolean {
  return PLAN_DEFINITIONS[planA].sortOrder > PLAN_DEFINITIONS[planB].sortOrder;
}

/**
 * Get the next higher plan
 */
export function getUpgradePlan(currentPlan: SubscriptionPlan): SubscriptionPlan | null {
  const plans = Object.values(PLAN_DEFINITIONS).sort((a, b) => a.sortOrder - b.sortOrder);
  const currentIndex = plans.findIndex(p => p.plan === currentPlan);
  
  if (currentIndex < 0 || currentIndex >= plans.length - 1) {
    return null;
  }
  
  return plans[currentIndex + 1].plan;
}

/**
 * Calculate price difference for upgrade
 */
export function calculateUpgradePrice(
  currentPlan: SubscriptionPlan,
  targetPlan: SubscriptionPlan,
  billingCycle: 'monthly' | 'yearly'
): number {
  const current = PLAN_DEFINITIONS[currentPlan];
  const target = PLAN_DEFINITIONS[targetPlan];
  
  const currentPrice = billingCycle === 'yearly' ? current.yearlyPrice : current.monthlyPrice;
  const targetPrice = billingCycle === 'yearly' ? target.yearlyPrice : target.monthlyPrice;
  
  return Math.max(0, targetPrice - currentPrice);
}
