// ===========================================
// Billing API - Subscription Management
// ===========================================
// POST /api/billing/subscribe
// Create or update subscription
// ===========================================

import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import {
  createSubscription,
  changeSubscription,
  getSubscription,
  PLAN_DEFINITIONS,
} from '@/domain/billing';
import { logger } from '@/infrastructure/logging/logger';
import { randomUUID } from 'crypto';

export const dynamic = 'force-dynamic';

export const POST = withAuth(async (request, { auth }) => {
  const correlationId = randomUUID();
  const log = logger.child({
    module: 'api',
    route: 'billing/subscribe',
    correlationId,
  });

  try {
    const body = await request.json();
    const { plan, billingCycle = 'MONTHLY' } = body;

    // Validate plan
    if (!plan || !['FREE', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE'].includes(plan)) {
      return NextResponse.json(
        { error: 'Invalid plan. Must be FREE, STARTER, PROFESSIONAL, or ENTERPRISE' },
        { status: 400 }
      );
    }

    if (!['MONTHLY', 'YEARLY'].includes(billingCycle)) {
      return NextResponse.json(
        { error: 'Invalid billingCycle. Must be MONTHLY or YEARLY' },
        { status: 400 }
      );
    }

    // Check if subscription exists
    const existing = await getSubscription(auth.firmId);
    
    let subscription;
    
    if (existing && existing.id !== 'free') {
      // Update existing subscription
      subscription = await changeSubscription({
        firmId: auth.firmId,
        newPlan: plan,
      }, correlationId);
      
      log.info({ plan, action: 'changed' }, 'Subscription changed');
    } else {
      // Create new subscription
      subscription = await createSubscription({
        firmId: auth.firmId,
        plan,
        billingCycle,
      }, correlationId);
      
      log.info({ plan, action: 'created' }, 'Subscription created');
    }

    const planDefinition = PLAN_DEFINITIONS[plan as keyof typeof PLAN_DEFINITIONS];

    return NextResponse.json({
      success: true,
      subscription: {
        id: subscription.id,
        plan: subscription.plan,
        planName: planDefinition.name,
        status: subscription.status,
        billingCycle: subscription.billingCycle,
        pricePerMonth: subscription.pricePerMonth,
        currentPeriodStart: subscription.currentPeriodStart,
        currentPeriodEnd: subscription.currentPeriodEnd,
        trialEndsAt: subscription.trialEndsAt,
      },
      // Include Razorpay order details for paid plans
      ...(plan !== 'FREE' && {
        payment: {
          amount: billingCycle === 'YEARLY' 
            ? planDefinition.pricing.yearly 
            : planDefinition.pricing.monthly,
          currency: 'INR',
          description: `${planDefinition.name} - ${billingCycle.toLowerCase()} subscription`,
        },
      }),
    });
  } catch (error) {
    log.error({ error }, 'Failed to create/update subscription');
    return NextResponse.json(
      { error: 'Failed to process subscription' },
      { status: 500 }
    );
  }
});
