// ===========================================
// Billing Domain - Feature Gate Service
// ===========================================
// Centralized feature gating based on plan limits
// ===========================================

import { prisma } from '@/lib/prisma';
import { logger } from '@/infrastructure/logging/logger';
import {
  SubscriptionPlan,
  SubscriptionStatus,
  FeatureCheckResult,
  GateType,
  PlanFeatures,
} from './billing.types';
import { getPlanDefinition, getPlanFeatures, getUpgradePlan } from './plan.definitions';

// Use any to handle models that may not exist yet
const db = prisma as any;

// ===========================================
// Feature Gates
// ===========================================

export type Feature =
  | 'CREATE_CLIENT'
  | 'AI_NOTICE_ANALYSIS'
  | 'GST_RECONCILIATION'
  | 'CLIENT_PORTAL'
  | 'INVITE_MEMBER'
  | 'CUSTOM_BRANDING'
  | 'API_ACCESS'
  | 'ADVANCED_REPORTS';

/**
 * Check if a feature is allowed for a firm
 */
export async function checkFeature(
  firmId: string,
  feature: Feature,
  correlationId?: string
): Promise<FeatureCheckResult> {
  const log = logger.child({
    module: 'billing',
    action: 'CHECK_FEATURE',
    firmId,
    feature,
    correlationId,
  });

  try {
    const subscription = db.subscription
      ? await db.subscription.findUnique({ where: { firmId } })
      : null;

    // No subscription = FREE plan
    const plan = subscription?.plan || 'FREE';
    const status = subscription?.status || 'ACTIVE';

    // Check subscription status
    if (status === 'CANCELLED') {
      return {
        gateType: 'READ_ONLY',
        allowed: false,
        reason: 'Your subscription has been cancelled. Please renew to access this feature.',
        upgradeUrl: '/dashboard/billing',
      };
    }

    if (status === 'PAST_DUE') {
      // Allow read-only access for critical compliance data
      if (['CREATE_CLIENT', 'AI_NOTICE_ANALYSIS', 'GST_RECONCILIATION'].includes(feature)) {
        return {
          gateType: 'SOFT_BLOCK',
          allowed: false,
          reason: 'Your payment is past due. Please update your payment method.',
          upgradeUrl: '/dashboard/billing',
        };
      }
    }

    // Check feature-specific gates
    switch (feature) {
      case 'CREATE_CLIENT':
        return await checkClientLimit(firmId, subscription, plan);
      
      case 'AI_NOTICE_ANALYSIS':
        return await checkAICredits(firmId, subscription, plan);
      
      case 'GST_RECONCILIATION':
        return await checkReconLimit(firmId, subscription, plan);
      
      case 'INVITE_MEMBER':
        return await checkMemberLimit(firmId, subscription, plan);
      
      default:
        return checkPlanFeature(plan, feature);
    }
  } catch (error) {
    log.error({ error }, 'Error checking feature');
    // Fail open for critical operations
    return { gateType: 'ALLOWED', allowed: true };
  }
}

// ===========================================
// Limit Checks
// ===========================================

async function checkClientLimit(
  firmId: string,
  subscription: any,
  plan: SubscriptionPlan
): Promise<FeatureCheckResult> {
  const limits = getPlanDefinition(plan).limits;
  
  const clientCount = await prisma.client.count({
    where: { firmId, deletedAt: null },
  });

  if (clientCount >= limits.clientsLimit) {
    const upgradePlan = getUpgradePlan(plan);
    return {
      gateType: 'SOFT_BLOCK',
      allowed: false,
      reason: `You have reached your client limit (${limits.clientsLimit}). Upgrade to add more clients.`,
      currentUsage: clientCount,
      limit: limits.clientsLimit,
      upgradeUrl: upgradePlan ? `/dashboard/billing/upgrade?plan=${upgradePlan}` : '/dashboard/billing',
    };
  }

  return { gateType: 'ALLOWED', allowed: true };
}

async function checkAICredits(
  firmId: string,
  subscription: any,
  plan: SubscriptionPlan
): Promise<FeatureCheckResult> {
  const limits = getPlanDefinition(plan).limits;
  const aiCreditsUsed = subscription?.aiCreditsUsed || 0;

  if (aiCreditsUsed >= limits.aiCreditsLimit) {
    const upgradePlan = getUpgradePlan(plan);
    return {
      gateType: 'SOFT_BLOCK',
      allowed: false,
      reason: `You have used all your AI credits (${limits.aiCreditsLimit}) for this month. Upgrade for more credits.`,
      currentUsage: aiCreditsUsed,
      limit: limits.aiCreditsLimit,
      upgradeUrl: upgradePlan ? `/dashboard/billing/upgrade?plan=${upgradePlan}` : '/dashboard/billing',
    };
  }

  return { gateType: 'ALLOWED', allowed: true };
}

async function checkReconLimit(
  firmId: string,
  subscription: any,
  plan: SubscriptionPlan
): Promise<FeatureCheckResult> {
  const limits = getPlanDefinition(plan).limits;
  
  // Count reconciliation runs this month
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const reconCount = await prisma.gSTReconciliationRun.count({
    where: {
      firmId,
      createdAt: { gte: startOfMonth },
    },
  });

  if (reconCount >= limits.reconRunsLimit) {
    const upgradePlan = getUpgradePlan(plan);
    return {
      gateType: 'SOFT_BLOCK',
      allowed: false,
      reason: `You have reached your reconciliation limit (${limits.reconRunsLimit}) for this month.`,
      currentUsage: reconCount,
      limit: limits.reconRunsLimit,
      upgradeUrl: upgradePlan ? `/dashboard/billing/upgrade?plan=${upgradePlan}` : '/dashboard/billing',
    };
  }

  return { gateType: 'ALLOWED', allowed: true };
}

async function checkMemberLimit(
  firmId: string,
  subscription: any,
  plan: SubscriptionPlan
): Promise<FeatureCheckResult> {
  const limits = getPlanDefinition(plan).limits;
  
  const memberCount = await prisma.firmMember.count({
    where: { firmId, deletedAt: null },
  });

  if (memberCount >= limits.membersLimit) {
    const upgradePlan = getUpgradePlan(plan);
    return {
      gateType: 'SOFT_BLOCK',
      allowed: false,
      reason: `You have reached your team member limit (${limits.membersLimit}). Upgrade to add more members.`,
      currentUsage: memberCount,
      limit: limits.membersLimit,
      upgradeUrl: upgradePlan ? `/dashboard/billing/upgrade?plan=${upgradePlan}` : '/dashboard/billing',
    };
  }

  return { gateType: 'ALLOWED', allowed: true };
}

function checkPlanFeature(
  plan: SubscriptionPlan,
  feature: Feature
): FeatureCheckResult {
  const features = getPlanFeatures(plan);
  
  const featureMap: Partial<Record<Feature, keyof PlanFeatures>> = {
    'CLIENT_PORTAL': 'clientPortal',
    'CUSTOM_BRANDING': 'customBranding',
    'API_ACCESS': 'apiAccess',
    'ADVANCED_REPORTS': 'advancedReports',
  };

  const featureKey = featureMap[feature];
  if (featureKey && !features[featureKey]) {
    const upgradePlan = getUpgradePlan(plan);
    return {
      gateType: 'HARD_BLOCK',
      allowed: false,
      reason: `This feature is not available on your current plan. Please upgrade to access it.`,
      upgradeUrl: upgradePlan ? `/dashboard/billing/upgrade?plan=${upgradePlan}` : '/dashboard/billing',
    };
  }

  return { gateType: 'ALLOWED', allowed: true };
}

// ===========================================
// Quick Checks (for middleware)
// ===========================================

/**
 * Quick check if firm can create clients
 */
export async function canCreateClient(firmId: string): Promise<boolean> {
  const result = await checkFeature(firmId, 'CREATE_CLIENT');
  return result.allowed;
}

/**
 * Quick check if firm can use AI
 */
export async function canUseAI(firmId: string): Promise<boolean> {
  const result = await checkFeature(firmId, 'AI_NOTICE_ANALYSIS');
  return result.allowed;
}

/**
 * Quick check if firm can run reconciliation
 */
export async function canRunReconciliation(firmId: string): Promise<boolean> {
  const result = await checkFeature(firmId, 'GST_RECONCILIATION');
  return result.allowed;
}
