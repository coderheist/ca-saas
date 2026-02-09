// ===========================================
// Billing API - Razorpay Webhook
// ===========================================
// POST /api/billing/webhook
// Handle payment events from Razorpay
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { recordPayment, handlePaymentFailure } from '@/domain/billing';
import { prisma } from '@/lib/prisma';
import { logger } from '@/infrastructure/logging/logger';
import { randomUUID } from 'crypto';

export const dynamic = 'force-dynamic';

// Razorpay webhook secret from environment
const WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || '';

export async function POST(request: NextRequest) {
  const correlationId = randomUUID();
  const log = logger.child({
    module: 'api',
    route: 'billing/webhook',
    correlationId,
  });

  try {
    const body = await request.text();
    const signature = request.headers.get('x-razorpay-signature');

    // Verify webhook signature
    if (WEBHOOK_SECRET && signature) {
      const expectedSignature = crypto
        .createHmac('sha256', WEBHOOK_SECRET)
        .update(body)
        .digest('hex');

      if (signature !== expectedSignature) {
        log.warn('Invalid webhook signature');
        return NextResponse.json(
          { error: 'Invalid signature' },
          { status: 401 }
        );
      }
    }

    const event = JSON.parse(body);
    const eventType = event.event;

    log.info({ eventType }, 'Webhook received');

    switch (eventType) {
      case 'payment.captured':
        await handlePaymentCaptured(event.payload, correlationId, log);
        break;

      case 'payment.failed':
        await handlePaymentFailed(event.payload, correlationId, log);
        break;

      case 'subscription.activated':
        await handleSubscriptionActivated(event.payload, correlationId, log);
        break;

      case 'subscription.charged':
        await handleSubscriptionCharged(event.payload, correlationId, log);
        break;

      case 'subscription.cancelled':
        await handleSubscriptionCancelled(event.payload, correlationId, log);
        break;

      default:
        log.info({ eventType }, 'Unhandled webhook event');
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    log.error({ error }, 'Webhook processing failed');
    return NextResponse.json(
      { error: 'Webhook processing failed' },
      { status: 500 }
    );
  }
}

// ===========================================
// Event Handlers
// ===========================================

async function handlePaymentCaptured(
  payload: any,
  correlationId: string,
  log: any
) {
  const payment = payload.payment?.entity;
  if (!payment) return;

  // Find firm by notes or contact info
  const firmId = payment.notes?.firmId;
  if (!firmId) {
    log.warn('No firmId in payment notes');
    return;
  }

  const result = await recordPayment(
    firmId,
    payment.id,
    payment.amount / 100, // Convert paise to rupees
    correlationId
  );

  if (result.success) {
    log.info({ paymentId: payment.id, firmId }, 'Payment recorded');
  } else {
    log.error({ error: result.error }, 'Failed to record payment');
  }
}

async function handlePaymentFailed(
  payload: any,
  correlationId: string,
  log: any
) {
  const payment = payload.payment?.entity;
  if (!payment) return;

  const firmId = payment.notes?.firmId;
  if (!firmId) return;

  await handlePaymentFailure(
    firmId,
    payment.id,
    payment.error_description || 'Payment failed',
    correlationId
  );

  log.warn({ paymentId: payment.id, firmId }, 'Payment failure recorded');
}

async function handleSubscriptionActivated(
  payload: any,
  correlationId: string,
  log: any
) {
  const subscription = payload.subscription?.entity;
  if (!subscription) return;

  const firmId = subscription.notes?.firmId;
  if (!firmId) return;

  // Update subscription with Razorpay ID
  await prisma.subscription.update({
    where: { firmId },
    data: {
      razorpaySubscriptionId: subscription.id,
      status: 'ACTIVE',
    },
  });

  log.info({ subscriptionId: subscription.id, firmId }, 'Subscription activated');
}

async function handleSubscriptionCharged(
  payload: any,
  correlationId: string,
  log: any
) {
  const subscription = payload.subscription?.entity;
  const payment = payload.payment?.entity;
  if (!subscription || !payment) return;

  const firmId = subscription.notes?.firmId;
  if (!firmId) return;

  await recordPayment(
    firmId,
    payment.id,
    payment.amount / 100,
    correlationId
  );

  log.info({ paymentId: payment.id, firmId }, 'Subscription charged');
}

async function handleSubscriptionCancelled(
  payload: any,
  correlationId: string,
  log: any
) {
  const subscription = payload.subscription?.entity;
  if (!subscription) return;

  // Find firm by Razorpay subscription ID
  const dbSub = await prisma.subscription.findFirst({
    where: { razorpaySubscriptionId: subscription.id },
  });

  if (dbSub) {
    await prisma.subscription.update({
      where: { id: dbSub.id },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
      },
    });

    log.info({ subscriptionId: subscription.id, firmId: dbSub.firmId }, 'Subscription cancelled via webhook');
  }
}
