// ===========================================
// API Route: Override Compliance Task
// ===========================================
// POST /api/compliance/override
// Override/cancel a compliance task (with audit trail)
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { 
  overrideTask,
  ComplianceError,
} from '@/domain/compliance';
import { canOverrideTasks } from '@/domain/compliance/compliance.policy';
import { requireAuthenticatedSession, getCorrelationId } from '@/infrastructure/auth/session';
import { isComplianceEngineEnabled } from '@/infrastructure/feature-flags/compliance.flag';
import { logger } from '@/infrastructure/logging/logger';

const OverrideReasonEnum = z.enum([
  'NOT_APPLICABLE',
  'CLIENT_INACTIVE',
  'DUPLICATE',
  'ERROR',
  'OTHER',
]);

const OverrideTaskRequestSchema = z.object({
  taskId: z.string().min(1),
  reason: OverrideReasonEnum,
  notes: z.string().min(10, 'Please provide a detailed explanation (min 10 characters)').max(2000),
});

export async function POST(request: NextRequest) {
  const correlationId = getCorrelationId();
  const log = logger.child({
    module: 'compliance',
    action: 'API_OVERRIDE_TASK',
    correlationId,
  });

  try {
    // Check feature flag
    if (!isComplianceEngineEnabled()) {
      log.warn('Compliance engine disabled');
      return NextResponse.json(
        { error: 'Service temporarily unavailable' },
        { status: 503 }
      );
    }

    // Require authenticated session with firm
    const session = await requireAuthenticatedSession();
    log.info({ userId: session.userId, firmId: session.firmId }, 'Override task request');

    // Check policy - only Admins and Partners can override
    if (!canOverrideTasks(session.role)) {
      log.warn({ role: session.role }, 'Permission denied to override tasks');
      return NextResponse.json(
        { error: 'Only Admins and Partners can override compliance tasks' },
        { status: 403 }
      );
    }

    // Parse and validate request body
    const body = await request.json();
    const validation = OverrideTaskRequestSchema.safeParse(body);

    if (!validation.success) {
      log.warn({ errors: validation.error.errors }, 'Validation failed');
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.errors },
        { status: 400 }
      );
    }

    const { taskId, reason, notes } = validation.data;

    // Combine reason and notes for the override
    const fullReason = `${reason}: ${notes}`;

    // Override the task
    const task = await overrideTask(
      session.firmId,
      taskId,
      session.userId,
      fullReason,
      'CANCELLED',
      correlationId
    );

    log.info(
      { taskId: task.id, taskType: task.taskType, reason },
      'Task overridden'
    );

    return NextResponse.json({
      success: true,
      task: {
        id: task.id,
        taskType: task.taskType,
        status: task.status,
        overrideReason: task.overrideReason,
        overriddenAt: task.overriddenAt,
        overriddenById: task.overriddenById,
      },
    });
  } catch (error) {
    if (error instanceof ComplianceError) {
      log.warn({ error: error.message, code: error.code }, 'Compliance error');
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }

    if (error instanceof Error && error.message === 'Authentication required') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (error instanceof Error && error.message === 'Firm association required') {
      return NextResponse.json(
        { error: 'You must be associated with a firm' },
        { status: 403 }
      );
    }

    log.error({ error }, 'Unexpected error overriding task');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
