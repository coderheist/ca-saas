// ===========================================
// Subscription & Billing Service
// ===========================================
// Handles plan enforcement, usage tracking,
// and Razorpay integration
// ===========================================

import { prisma } from '@/lib/prisma';
import Razorpay from 'razorpay';
import { SubscriptionPlan, SubscriptionStatus } from '@prisma/client';
import type { UsageStats, SubscriptionWithUsage, PlanLimits } from '@/types';
import { differenceInDays } from 'date-fns';

// Initialize Razorpay
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID || '',
  key_secret: process.env.RAZORPAY_KEY_SECRET || '',
});

// ===========================================
// Plan Limits Configuration
// ===========================================

export const PLAN_LIMITS: Record<SubscriptionPlan, PlanLimits> = {
  FREE: {
    clientsLimit: 3,
    aiCreditsLimit: 10,
    storageLimitMb: 100,
    membersLimit: 1,
  },
  STARTER: {
    clientsLimit: 25,
    aiCreditsLimit: 100,
    storageLimitMb: 1024,
    membersLimit: 2,
  },
  PROFESSIONAL: {
    clientsLimit: 100,
    aiCreditsLimit: 500,
    storageLimitMb: 5120,
    membersLimit: 10,
  },
  ENTERPRISE: {
    clientsLimit: 500,
    aiCreditsLimit: 2000,
    storageLimitMb: 20480,
    membersLimit: 50,
  },
};

// ===========================================
// Usage Tracking
// ===========================================

export async function getUsageStats(firmId: string): Promise<UsageStats> {
  const subscription = await prisma.subscription.findUnique({
    where: { firmId },
  });

  if (!subscription) {
    // Return free tier limits for firms without subscription
    return {
      clientsUsed: 0,
      clientsLimit: PLAN_LIMITS.FREE.clientsLimit,
      clientsPercentage: 0,
      aiCreditsUsed: 0,
      aiCreditsLimit: PLAN_LIMITS.FREE.aiCreditsLimit,
      aiCreditsPercentage: 0,
      storageUsedMb: 0,
      storageLimitMb: PLAN_LIMITS.FREE.storageLimitMb,
      storagePercentage: 0,
    };
  }

  const clientsPercentage = Math.round(
    (subscription.clientsUsed / subscription.clientsLimit) * 100
  );
  const aiCreditsPercentage = Math.round(
    (subscription.aiCreditsUsed / subscription.aiCreditsLimit) * 100
  );
  const storagePercentage = Math.round(
    (subscription.storageUsedMb / subscription.storageLimitMb) * 100
  );

  return {
    clientsUsed: subscription.clientsUsed,
    clientsLimit: subscription.clientsLimit,
    clientsPercentage,
    aiCreditsUsed: subscription.aiCreditsUsed,
    aiCreditsLimit: subscription.aiCreditsLimit,
    aiCreditsPercentage,
    storageUsedMb: subscription.storageUsedMb,
    storageLimitMb: subscription.storageLimitMb,
    storagePercentage,
  };
}

export async function getSubscriptionWithUsage(
  firmId: string
): Promise<SubscriptionWithUsage | null> {
  const subscription = await prisma.subscription.findUnique({
    where: { firmId },
  });

  if (!subscription) {
    return null;
  }

  const usage = await getUsageStats(firmId);
  const isOverLimit =
    usage.clientsUsed >= usage.clientsLimit ||
    usage.aiCreditsUsed >= usage.aiCreditsLimit ||
    usage.storageUsedMb >= usage.storageLimitMb;

  const daysRemaining = differenceInDays(
    subscription.currentPeriodEnd,
    new Date()
  );

  return {
    ...subscription,
    usage,
    isOverLimit,
    daysRemaining: Math.max(0, daysRemaining),
  };
}

// ===========================================
// Limit Enforcement
// ===========================================

export interface LimitCheckResult {
  allowed: boolean;
  reason?: string;
  currentUsage: number;
  limit: number;
  upgradeRequired: boolean;
}

export async function checkClientLimit(firmId: string): Promise<LimitCheckResult> {
  const subscription = await prisma.subscription.findUnique({
    where: { firmId },
  });

  const limits = subscription
    ? PLAN_LIMITS[subscription.plan]
    : PLAN_LIMITS.FREE;
  const currentUsage = subscription?.clientsUsed || 0;

  if (currentUsage >= limits.clientsLimit) {
    return {
      allowed: false,
      reason: `You've reached the client limit (${limits.clientsLimit}) for your plan. Please upgrade to add more clients.`,
      currentUsage,
      limit: limits.clientsLimit,
      upgradeRequired: true,
    };
  }

  return {
    allowed: true,
    currentUsage,
    limit: limits.clientsLimit,
    upgradeRequired: false,
  };
}

export async function checkAICreditsLimit(firmId: string): Promise<LimitCheckResult> {
  const subscription = await prisma.subscription.findUnique({
    where: { firmId },
  });

  const limits = subscription
    ? PLAN_LIMITS[subscription.plan]
    : PLAN_LIMITS.FREE;
  const currentUsage = subscription?.aiCreditsUsed || 0;

  if (currentUsage >= limits.aiCreditsLimit) {
    return {
      allowed: false,
      reason: `You've used all AI credits (${limits.aiCreditsLimit}) for this month. Credits reset at the start of your billing cycle.`,
      currentUsage,
      limit: limits.aiCreditsLimit,
      upgradeRequired: true,
    };
  }

  return {
    allowed: true,
    currentUsage,
    limit: limits.aiCreditsLimit,
    upgradeRequired: false,
  };
}

export async function checkStorageLimit(
  firmId: string,
  additionalMb: number
): Promise<LimitCheckResult> {
  const subscription = await prisma.subscription.findUnique({
    where: { firmId },
  });

  const limits = subscription
    ? PLAN_LIMITS[subscription.plan]
    : PLAN_LIMITS.FREE;
  const currentUsage = subscription?.storageUsedMb || 0;

  if (currentUsage + additionalMb > limits.storageLimitMb) {
    return {
      allowed: false,
      reason: `This upload would exceed your storage limit (${limits.storageLimitMb} MB). Please upgrade or delete some files.`,
      currentUsage,
      limit: limits.storageLimitMb,
      upgradeRequired: true,
    };
  }

  return {
    allowed: true,
    currentUsage,
    limit: limits.storageLimitMb,
    upgradeRequired: false,
  };
}

// ===========================================
// Usage Increment
// ===========================================

export async function incrementClientCount(firmId: string): Promise<void> {
  await prisma.subscription.updateMany({
    where: { firmId },
    data: {
      clientsUsed: { increment: 1 },
    },
  });
}

export async function decrementClientCount(firmId: string): Promise<void> {
  const subscription = await prisma.subscription.findUnique({
    where: { firmId },
  });

  if (subscription && subscription.clientsUsed > 0) {
    await prisma.subscription.update({
      where: { firmId },
      data: {
        clientsUsed: { decrement: 1 },
      },
    });
  }
}

export async function incrementStorageUsage(
  firmId: string,
  megabytes: number
): Promise<void> {
  await prisma.subscription.updateMany({
    where: { firmId },
    data: {
      storageUsedMb: { increment: Math.ceil(megabytes) },
    },
  });
}

// ===========================================
// Razorpay Integration
// ===========================================

export async function createRazorpaySubscription(
  firmId: string,
  plan: SubscriptionPlan,
  customerId?: string
): Promise<{ subscriptionId: string; shortUrl: string }> {
  const planConfig = await prisma.planConfig.findUnique({
    where: { plan },
  });

  if (!planConfig) {
    throw new Error(`Plan configuration not found for ${plan}`);
  }

  // Create or get Razorpay customer
  let razorpayCustomerId = customerId;
  if (!razorpayCustomerId) {
    const firm = await prisma.firm.findUnique({
      where: { id: firmId },
      include: { owner: true },
    });

    if (!firm) {
      throw new Error('Firm not found');
    }

    const customer = await razorpay.customers.create({
      name: firm.name,
      email: firm.owner.email || '',
      contact: firm.phone || '',
    });

    razorpayCustomerId = customer.id;
  }

  // Create Razorpay subscription
  // Note: You need to create plans in Razorpay Dashboard first
  const subscription = await razorpay.subscriptions.create({
    plan_id: `plan_${plan.toLowerCase()}`, // Configure in Razorpay Dashboard
    customer_notify: 1,
    total_count: 12, // 12 months
  } as Parameters<typeof razorpay.subscriptions.create>[0]);

  return {
    subscriptionId: (subscription as { id: string }).id,
    shortUrl: (subscription as { short_url: string }).short_url,
  };
}

// ===========================================
// Webhook Handlers
// ===========================================

export async function handleSubscriptionActivated(
  razorpaySubscriptionId: string,
  planId: string
): Promise<void> {
  // Find the subscription by Razorpay ID
  const subscription = await prisma.subscription.findFirst({
    where: { razorpaySubscriptionId },
  });

  if (!subscription) {
    console.error(`Subscription not found: ${razorpaySubscriptionId}`);
    return;
  }

  // Determine plan from Razorpay plan ID
  const plan = planId.replace('plan_', '').toUpperCase() as SubscriptionPlan;
  const limits = PLAN_LIMITS[plan] || PLAN_LIMITS.STARTER;

  await prisma.subscription.update({
    where: { id: subscription.id },
    data: {
      status: SubscriptionStatus.ACTIVE,
      plan,
      clientsLimit: limits.clientsLimit,
      aiCreditsLimit: limits.aiCreditsLimit,
      storageLimitMb: limits.storageLimitMb,
    },
  });
}

export async function handlePaymentSuccess(
  razorpayPaymentId: string,
  razorpaySubscriptionId: string,
  amount: number
): Promise<void> {
  const subscription = await prisma.subscription.findFirst({
    where: { razorpaySubscriptionId },
  });

  if (!subscription) {
    console.error(`Subscription not found for payment: ${razorpaySubscriptionId}`);
    return;
  }

  // Record payment
  await prisma.payment.create({
    data: {
      subscriptionId: subscription.id,
      razorpayPaymentId,
      amount: amount / 100, // Razorpay sends amount in paise
      status: 'COMPLETED',
      paidAt: new Date(),
    },
  });

  // Reset monthly AI credits on new billing cycle
  await prisma.subscription.update({
    where: { id: subscription.id },
    data: {
      aiCreditsUsed: 0,
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  });
}

export async function handleSubscriptionCancelled(
  razorpaySubscriptionId: string
): Promise<void> {
  await prisma.subscription.updateMany({
    where: { razorpaySubscriptionId },
    data: {
      status: SubscriptionStatus.CANCELLED,
      cancelledAt: new Date(),
    },
  });
}

// ===========================================
// Free Trial Management
// ===========================================

export async function createFreeTrialSubscription(firmId: string): Promise<void> {
  const trialDays = 14;
  const now = new Date();
  const trialEnd = new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000);

  await prisma.subscription.create({
    data: {
      firmId,
      plan: SubscriptionPlan.FREE,
      status: SubscriptionStatus.TRIALING,
      currentPeriodStart: now,
      currentPeriodEnd: trialEnd,
      trialEndsAt: trialEnd,
      clientsLimit: PLAN_LIMITS.STARTER.clientsLimit, // Give Starter limits during trial
      aiCreditsLimit: PLAN_LIMITS.STARTER.aiCreditsLimit,
      storageLimitMb: PLAN_LIMITS.STARTER.storageLimitMb,
    },
  });
}
