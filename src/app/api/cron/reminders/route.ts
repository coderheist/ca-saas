// ===========================================
// Cron API - Reminder Runner
// ===========================================
// GET /api/cron/reminders
// Triggered by Vercel Cron or external scheduler
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { runDailyReminders, resetMonthlyAICredits } from '@/infrastructure/cron/reminder-runner';
import { logger } from '@/infrastructure/logging/logger';
import { randomUUID } from 'crypto';

export const dynamic = 'force-dynamic';
export const maxDuration = 300; // 5 minutes max

// Cron secret to prevent unauthorized access
const CRON_SECRET = process.env.CRON_SECRET;

export async function GET(request: NextRequest) {
  const correlationId = randomUUID();
  const log = logger.child({
    module: 'api',
    route: 'cron/reminders',
    correlationId,
  });

  // Verify cron secret
  const authHeader = request.headers.get('authorization');
  if (CRON_SECRET && authHeader !== `Bearer ${CRON_SECRET}`) {
    log.warn('Unauthorized cron request');
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    log.info('Starting reminder cron job');

    // Run daily reminders
    const stats = await runDailyReminders();

    // Check if it's the first of the month - reset AI credits
    const today = new Date();
    if (today.getDate() === 1) {
      await resetMonthlyAICredits();
      log.info('Monthly AI credits reset completed');
    }

    log.info({ stats }, 'Reminder cron job completed');

    return NextResponse.json({
      success: true,
      stats,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    log.error({ error }, 'Reminder cron job failed');
    return NextResponse.json(
      { error: 'Cron job failed', details: String(error) },
      { status: 500 }
    );
  }
}
