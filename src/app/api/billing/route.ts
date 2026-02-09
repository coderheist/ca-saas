// ===========================================
// Billing API - Current Plan & Usage
// ===========================================
// GET /api/billing
// Get current subscription and usage details
// ===========================================

import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import {
  getSubscription,
  getUsageSummary,
  checkApproachingLimits,
  getPlanDefinition,
} from '@/domain/billing';
import { logger } from '@/infrastructure/logging/logger';
import { randomUUID } from 'crypto';

export const dynamic = 'force-dynamic';

export const GET = withAuth(async (_request, { auth }) => {
  const correlationId = randomUUID();
  const log = logger.child({
    module: 'api',
    route: 'billing',
    correlationId,
  });

  try {
    const [subscription, usage, warnings] = await Promise.all([
      getSubscription(auth.firmId),
      getUsageSummary(auth.firmId),
      checkApproachingLimits(auth.firmId),
    ]);

    if (!subscription) {
      return NextResponse.json({ error: 'Subscription not found' }, { status: 404 });
    }

    const planDefinition = getPlanDefinition(subscription.plan);

    log.info({ plan: subscription.plan }, 'Billing info fetched');

    return NextResponse.json({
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
        cancelledAt: subscription.cancelledAt,
      },
      usage: {
        clients: usage.usage.clients,
        members: usage.usage.members,
        aiCredits: usage.usage.aiCredits,
        reconciliations: usage.usage.reconciliations,
      },
      features: planDefinition.features,
      limits: planDefinition.limits,
      warnings,
    });
  } catch (error) {
    log.error({ error }, 'Failed to fetch billing info');
    return NextResponse.json(
      { error: 'Failed to fetch billing info' },
      { status: 500 }
    );
  }
});
