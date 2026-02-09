// ===========================================
// API Route: Daily Task Check (Cron)
// ===========================================
// GET /api/cron/daily-task-check
// Called by Vercel cron to mark overdue tasks
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { runDailyTaskCheck } from '@/infrastructure/cron/daily-task-check';
import { isComplianceEngineEnabled } from '@/infrastructure/feature-flags/compliance.flag';
import { logger } from '@/infrastructure/logging/logger';

// Secret for cron authentication
const CRON_SECRET = process.env.CRON_SECRET;

export async function GET(request: NextRequest) {
  const correlationId = `cron-${Date.now()}`;
  const log = logger.child({
    module: 'compliance',
    action: 'CRON_DAILY_TASK_CHECK',
    correlationId,
  });

  try {
    // Verify cron secret (Vercel sends this in Authorization header)
    const authHeader = request.headers.get('authorization');
    
    if (CRON_SECRET && authHeader !== `Bearer ${CRON_SECRET}`) {
      log.warn('Invalid cron authorization');
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Check feature flag
    if (!isComplianceEngineEnabled()) {
      log.warn('Compliance engine disabled, skipping cron');
      return NextResponse.json({
        success: true,
        message: 'Compliance engine disabled',
        tasksMarked: 0,
      });
    }

    log.info('Starting daily task check');

    // Run the daily check
    const result = await runDailyTaskCheck();

    log.info(result, 'Daily task check completed');

    return NextResponse.json(result);
  } catch (error) {
    log.error({ error }, 'Failed to run daily task check');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// Route segment config (replaces deprecated config export)
export const maxDuration = 60; // 60 seconds max
