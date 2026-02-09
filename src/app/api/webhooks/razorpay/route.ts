// ===========================================
// Razorpay Webhook Handler
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import {
  handleSubscriptionActivated,
  handlePaymentSuccess,
  handleSubscriptionCancelled,
} from '@/services/subscription.service';

// Verify Razorpay webhook signature
function verifyWebhookSignature(
  body: string,
  signature: string,
  secret: string
): boolean {
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(body)
    .digest('hex');
  return crypto.timingSafeEqual(
    Buffer.from(signature),
    Buffer.from(expectedSignature)
  );
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.text();
    const signature = request.headers.get('x-razorpay-signature');

    if (!signature) {
      return NextResponse.json(
        { error: 'Missing signature' },
        { status: 400 }
      );
    }

    // Verify signature
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret) {
      console.error('RAZORPAY_WEBHOOK_SECRET not configured');
      return NextResponse.json(
        { error: 'Webhook not configured' },
        { status: 500 }
      );
    }

    const isValid = verifyWebhookSignature(body, signature, webhookSecret);
    if (!isValid) {
      console.error('Invalid webhook signature');
      return NextResponse.json(
        { error: 'Invalid signature' },
        { status: 401 }
      );
    }

    const event = JSON.parse(body);
    const eventType = event.event;
    const payload = event.payload;

    console.log(`Processing Razorpay webhook: ${eventType}`);

    switch (eventType) {
      case 'subscription.activated':
        await handleSubscriptionActivated(
          payload.subscription.entity.id,
          payload.subscription.entity.plan_id
        );
        break;

      case 'subscription.charged':
      case 'payment.captured':
        if (payload.payment?.entity) {
          await handlePaymentSuccess(
            payload.payment.entity.id,
            payload.subscription?.entity?.id || '',
            payload.payment.entity.amount
          );
        }
        break;

      case 'subscription.cancelled':
      case 'subscription.halted':
        await handleSubscriptionCancelled(payload.subscription.entity.id);
        break;

      case 'payment.failed':
        // Log failed payment but don't take action yet
        // Razorpay will retry
        console.log('Payment failed:', payload.payment?.entity?.id);
        break;

      default:
        console.log(`Unhandled event type: ${eventType}`);
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('Webhook processing error:', error);
    return NextResponse.json(
      { error: 'Webhook processing failed' },
      { status: 500 }
    );
  }
}
