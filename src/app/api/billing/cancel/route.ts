// ===========================================
// Billing API - Cancel Subscription
// ===========================================
// POST /api/billing/cancel
// Cancel subscription (keeps access until period end)
// ===========================================

import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import { cancelSubscription, reactivateSubscription } from '@/domain/billing';
import { logger } from '@/infrastructure/logging/logger';
import { randomUUID } from 'crypto';

export const dynamic = 'force-dynamic';

export const POST = withAuth(async (request, { auth }) => {
  const correlationId = randomUUID();
  const log = logger.child({
    module: 'api',
    route: 'billing/cancel',
    correlationId,
  });

  try {
    const body = await request.json();
    const { reason, reactivate = false } = body;

    if (reactivate) {
      // Reactivate cancelled subscription
      const subscription = await reactivateSubscription(auth.firmId, correlationId);
      
      log.info('Subscription reactivated');
      
      return NextResponse.json({
        success: true,
        message: 'Subscription reactivated successfully',
        subscription: {
          id: subscription.id,
          plan: subscription.plan,
          status: subscription.status,
          currentPeriodEnd: subscription.currentPeriodEnd,
        },
      });
    }

    // Cancel subscription
    const subscription = await cancelSubscription({
      firmId: auth.firmId,
      reason: reason || 'No reason provided',
    }, correlationId);

    log.info({ reason }, 'Subscription cancelled');

    return NextResponse.json({
      success: true,
      message: 'Subscription cancelled. You will have access until the end of your current billing period.',
      subscription: {
        id: subscription.id,
        plan: subscription.plan,
        status: subscription.status,
        currentPeriodEnd: subscription.currentPeriodEnd,
        cancelledAt: subscription.cancelledAt,
      },
    });
  } catch (error) {
    log.error({ error }, 'Failed to cancel subscription');
    return NextResponse.json(
      { error: 'Failed to cancel subscription' },
      { status: 500 }
    );
  }
});
