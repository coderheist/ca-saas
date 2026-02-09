// ===========================================
// Billing Domain - Subscription Service
// ===========================================
// Manages subscription lifecycle and payments
// ===========================================

import { prisma } from '@/lib/prisma';
import { logger } from '@/infrastructure/logging/logger';
import { getPlanDefinition, PLAN_DEFINITIONS } from './plan.definitions';
import {
  SubscriptionPlan,
  SubscriptionStatus,
  CreateSubscriptionInput,
  CancelSubscriptionInput,
  ChangeSubscriptionInput,
  SubscriptionData,
  PaymentResult,
} from './billing.types';

// Use any to handle models that may not exist yet
const db = prisma as any;

// ===========================================
// Subscription Management
// ===========================================

/**
 * Create a new subscription for a firm
 */
export async function createSubscription(
  input: CreateSubscriptionInput,
  correlationId?: string
): Promise<SubscriptionData> {
  const log = logger.child({
    module: 'billing',
    action: 'CREATE_SUBSCRIPTION',
    firmId: input.firmId,
    plan: input.plan,
    correlationId,
  });

  try {
    // Check if subscription already exists
    if (!db.subscription) {
      throw new Error('Subscription model not available');
    }
    const existing = await db.subscription.findUnique({
      where: { firmId: input.firmId },
    });

    if (existing) {
      throw new Error('Subscription already exists for this firm');
    }

    const planDef = getPlanDefinition(input.plan);
    
    // Calculate billing period
    const currentPeriodStart = new Date();
    const currentPeriodEnd = new Date();
    if (input.billingCycle === 'YEARLY') {
      currentPeriodEnd.setFullYear(currentPeriodEnd.getFullYear() + 1);
    } else {
      currentPeriodEnd.setMonth(currentPeriodEnd.getMonth() + 1);
    }

    // Create subscription
    const subscription = await db.subscription.create({
      data: {
        firmId: input.firmId,
        plan: input.plan,
        status: 'TRIALING',
        billingCycle: input.billingCycle || 'MONTHLY',
        pricePerMonth: planDef.pricing.monthly,
        currentPeriodStart,
        currentPeriodEnd,
        trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // 14 day trial
        aiCreditsUsed: 0,
        aiCreditsResetAt: currentPeriodEnd,
      },
    });

    log.info({ subscriptionId: subscription.id }, 'Subscription created');

    return mapToSubscriptionData(subscription);
  } catch (error) {
    log.error({ error }, 'Failed to create subscription');
    throw error;
  }
}

/**
 * Get subscription for a firm
 */
export async function getSubscription(
  firmId: string
): Promise<SubscriptionData | null> {
  if (!db.subscription) {
    // Return default free plan if model not available
    return {
      id: 'free',
      firmId,
      plan: 'FREE',
      status: 'ACTIVE',
      billingCycle: 'MONTHLY',
      pricePerMonth: 0,
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      aiCreditsUsed: 0,
    };
  }
  const subscription = await db.subscription.findUnique({
    where: { firmId },
  });

  if (!subscription) {
    // Return default free plan
    return {
      id: 'free',
      firmId,
      plan: 'FREE',
      status: 'ACTIVE',
      billingCycle: 'MONTHLY',
      pricePerMonth: 0,
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      aiCreditsUsed: 0,
    };
  }

  return mapToSubscriptionData(subscription);
}

/**
 * Change subscription plan
 */
export async function changeSubscription(
  input: ChangeSubscriptionInput,
  correlationId?: string
): Promise<SubscriptionData> {
  const log = logger.child({
    module: 'billing',
    action: 'CHANGE_SUBSCRIPTION',
    firmId: input.firmId,
    newPlan: input.newPlan,
    correlationId,
  });

  try {
    if (!db.subscription) {
      throw new Error('Subscription model not available');
    }
    const existing = await db.subscription.findUnique({
      where: { firmId: input.firmId },
    });

    if (!existing) {
      throw new Error('No subscription found');
    }

    const newPlanDef = getPlanDefinition(input.newPlan);
    const isUpgrade = getPlanTier(input.newPlan) > getPlanTier(existing.plan);

    // Update subscription
    const subscription = await db.subscription.update({
      where: { firmId: input.firmId },
      data: {
        plan: input.newPlan,
        pricePerMonth: newPlanDef.pricing.monthly,
        status: existing.status === 'TRIALING' ? 'TRIALING' : 'ACTIVE',
        // If downgrade, schedule at end of period
        ...(isUpgrade ? {} : { scheduledChangeAt: existing.currentPeriodEnd }),
      },
    });

    log.info({ 
      subscriptionId: subscription.id,
      isUpgrade,
    }, 'Subscription changed');

    return mapToSubscriptionData(subscription);
  } catch (error) {
    log.error({ error }, 'Failed to change subscription');
    throw error;
  }
}

/**
 * Cancel subscription
 */
export async function cancelSubscription(
  input: CancelSubscriptionInput,
  correlationId?: string
): Promise<SubscriptionData> {
  const log = logger.child({
    module: 'billing',
    action: 'CANCEL_SUBSCRIPTION',
    firmId: input.firmId,
    correlationId,
  });

  try {
    if (!db.subscription) {
      throw new Error('Subscription model not available');
    }
    const subscription = await db.subscription.update({
      where: { firmId: input.firmId },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
        cancellationReason: input.reason,
        // Keep access until period ends
        cancelAtPeriodEnd: true,
      },
    });

    log.info({ subscriptionId: subscription.id }, 'Subscription cancelled');

    return mapToSubscriptionData(subscription);
  } catch (error) {
    log.error({ error }, 'Failed to cancel subscription');
    throw error;
  }
}

/**
 * Reactivate cancelled subscription
 */
export async function reactivateSubscription(
  firmId: string,
  correlationId?: string
): Promise<SubscriptionData> {
  const log = logger.child({
    module: 'billing',
    action: 'REACTIVATE_SUBSCRIPTION',
    firmId,
    correlationId,
  });

  try {
    if (!db.subscription) {
      throw new Error('Subscription model not available');
    }
    const subscription = await db.subscription.update({
      where: { firmId },
      data: {
        status: 'ACTIVE',
        cancelledAt: null,
        cancellationReason: null,
        cancelAtPeriodEnd: false,
      },
    });

    log.info({ subscriptionId: subscription.id }, 'Subscription reactivated');

    return mapToSubscriptionData(subscription);
  } catch (error) {
    log.error({ error }, 'Failed to reactivate subscription');
    throw error;
  }
}

// ===========================================
// Billing Operations
// ===========================================

/**
 * Record payment for subscription
 */
export async function recordPayment(
  firmId: string,
  razorpayPaymentId: string,
  amount: number,
  correlationId?: string
): Promise<PaymentResult> {
  const log = logger.child({
    module: 'billing',
    action: 'RECORD_PAYMENT',
    firmId,
    razorpayPaymentId,
    amount,
    correlationId,
  });

  try {
    if (!db.subscription) {
      return { success: false, error: 'Subscription model not available' };
    }
    const subscription = await db.subscription.findUnique({
      where: { firmId },
    });

    if (!subscription) {
      return { success: false, error: 'Subscription not found' };
    }

    // Create payment record
    if (db.payment) {
      await db.payment.create({
        data: {
          subscriptionId: subscription.id,
          razorpayPaymentId,
          amount,
          currency: 'INR',
          status: 'SUCCESS',
          paidAt: new Date(),
        },
      });
    }

    // Update subscription status and period
    const newPeriodStart = new Date();
    const newPeriodEnd = new Date();
    if (subscription.billingCycle === 'YEARLY') {
      newPeriodEnd.setFullYear(newPeriodEnd.getFullYear() + 1);
    } else {
      newPeriodEnd.setMonth(newPeriodEnd.getMonth() + 1);
    }

    await db.subscription.update({
      where: { id: subscription.id },
      data: {
        status: 'ACTIVE',
        currentPeriodStart: newPeriodStart,
        currentPeriodEnd: newPeriodEnd,
        lastPaymentAt: new Date(),
      },
    });

    log.info({ subscriptionId: subscription.id }, 'Payment recorded');

    return { success: true, subscriptionId: subscription.id };
  } catch (error) {
    log.error({ error }, 'Failed to record payment');
    return { success: false, error: 'Payment recording failed' };
  }
}

/**
 * Handle payment failure
 */
export async function handlePaymentFailure(
  firmId: string,
  razorpayPaymentId: string,
  errorMessage: string,
  correlationId?: string
): Promise<void> {
  const log = logger.child({
    module: 'billing',
    action: 'PAYMENT_FAILURE',
    firmId,
    razorpayPaymentId,
    correlationId,
  });

  try {
    if (!db.subscription) {
      return;
    }
    const subscription = await db.subscription.findUnique({
      where: { firmId },
    });

    if (!subscription) {
      return;
    }

    // Record failed payment
    if (db.payment) {
      await db.payment.create({
        data: {
          subscriptionId: subscription.id,
          razorpayPaymentId,
          amount: subscription.pricePerMonth,
          currency: 'INR',
          status: 'FAILED',
          failureReason: errorMessage,
        },
      });
    }

    // Update subscription to past due
    await db.subscription.update({
      where: { id: subscription.id },
      data: {
        status: 'PAST_DUE',
        paymentFailedAt: new Date(),
        paymentRetryCount: { increment: 1 },
      },
    });

    log.warn({ subscriptionId: subscription.id }, 'Payment failed');
  } catch (error) {
    log.error({ error }, 'Failed to handle payment failure');
  }
}

// ===========================================
// AI Credits Management
// ===========================================

/**
 * Increment AI credits used
 */
export async function incrementAICredits(
  firmId: string,
  credits: number = 1
): Promise<void> {
  if (!db.subscription) {
    return;
  }
  await db.subscription.update({
    where: { firmId },
    data: {
      aiCreditsUsed: { increment: credits },
    },
  });
}

/**
 * Reset AI credits (called monthly)
 */
export async function resetAICredits(firmId: string): Promise<void> {
  if (!db.subscription) {
    return;
  }
  const nextReset = new Date();
  nextReset.setMonth(nextReset.getMonth() + 1);

  await db.subscription.update({
    where: { firmId },
    data: {
      aiCreditsUsed: 0,
      aiCreditsResetAt: nextReset,
    },
  });
}

// ===========================================
// Helpers
// ===========================================

function mapToSubscriptionData(subscription: any): SubscriptionData {
  return {
    id: subscription.id,
    firmId: subscription.firmId,
    plan: subscription.plan,
    status: subscription.status,
    billingCycle: subscription.billingCycle,
    pricePerMonth: subscription.pricePerMonth,
    currentPeriodStart: subscription.currentPeriodStart,
    currentPeriodEnd: subscription.currentPeriodEnd,
    trialEndsAt: subscription.trialEndsAt,
    cancelledAt: subscription.cancelledAt,
    aiCreditsUsed: subscription.aiCreditsUsed,
    aiCreditsResetAt: subscription.aiCreditsResetAt,
  };
}

function getPlanTier(plan: SubscriptionPlan): number {
  const tiers: Record<SubscriptionPlan, number> = {
    FREE: 0,
    STARTER: 1,
    PROFESSIONAL: 2,
    ENTERPRISE: 3,
  };
  return tiers[plan];
}
