// ===========================================
// Communication API - Trigger Reminder
// ===========================================
// POST /api/communications/trigger
// Manually trigger a reminder for a task
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import { ReminderEngine } from '@/domain/communication/reminder.engine';
import { checkFeature } from '@/domain/billing';
import { logger } from '@/infrastructure/logging/logger';
import { randomUUID } from 'crypto';

export const dynamic = 'force-dynamic';

export const POST = withAuth(async (request, { auth }) => {
  const correlationId = randomUUID();
  const log = logger.child({
    module: 'api',
    route: 'communications/trigger',
    correlationId,
  });

  try {
    const body = await request.json();
    const { taskId, type = 'REMINDER' } = body;

    if (!taskId) {
      return NextResponse.json(
        { error: 'taskId is required' },
        { status: 400 }
      );
    }

    // Check feature access
    const featureCheck = await checkFeature(auth.firmId, 'CREATE_CLIENT', correlationId);
    if (!featureCheck.allowed && featureCheck.gateType === 'READ_ONLY') {
      return NextResponse.json({
        error: featureCheck.reason,
        upgradeUrl: featureCheck.upgradeUrl,
      }, { status: 403 });
    }

    // Trigger reminder
    const engine = new ReminderEngine(auth.firmId, correlationId);
    const result = await engine.triggerReminder(taskId, type, correlationId);

    log.info({ taskId, result }, 'Reminder triggered');

    return NextResponse.json(result);
  } catch (error) {
    log.error({ error }, 'Failed to trigger reminder');
    return NextResponse.json(
      { error: 'Failed to trigger reminder' },
      { status: 500 }
    );
  }
});
