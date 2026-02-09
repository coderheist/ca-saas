// ===========================================
// API Route: Complete Compliance Task
// ===========================================
// POST /api/compliance/complete
// Marks a compliance task as complete
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { 
  completeTask,
  ComplianceError,
} from '@/domain/compliance';
import { canCompleteTasks } from '@/domain/compliance/compliance.policy';
import { requireAuthenticatedSession, getCorrelationId } from '@/infrastructure/auth/session';
import { isComplianceEngineEnabled } from '@/infrastructure/feature-flags/compliance.flag';
import { logger } from '@/infrastructure/logging/logger';

const CompleteTaskRequestSchema = z.object({
  taskId: z.string().min(1),
  notes: z.string().max(2000).optional(),
});

export async function POST(request: NextRequest) {
  const correlationId = getCorrelationId();
  const log = logger.child({
    module: 'compliance',
    action: 'API_COMPLETE_TASK',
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
    log.info({ userId: session.userId, firmId: session.firmId }, 'Complete task request');

    // Check policy
    if (!canCompleteTasks(session.role)) {
      log.warn({ role: session.role }, 'Permission denied to complete tasks');
      return NextResponse.json(
        { error: 'You do not have permission to complete tasks' },
        { status: 403 }
      );
    }

    // Parse and validate request body
    const body = await request.json();
    const validation = CompleteTaskRequestSchema.safeParse(body);

    if (!validation.success) {
      log.warn({ errors: validation.error.errors }, 'Validation failed');
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.errors },
        { status: 400 }
      );
    }

    const { taskId, notes } = validation.data;

    // Complete the task
    const task = await completeTask(
      session.firmId,
      taskId,
      session.userId,
      notes,
      correlationId
    );

    log.info({ taskId: task.id, taskType: task.taskType }, 'Task completed');

    return NextResponse.json({
      success: true,
      task: {
        id: task.id,
        taskType: task.taskType,
        status: task.status,
        completedAt: task.completedAt,
        completedById: task.completedById,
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

    log.error({ error }, 'Unexpected error completing task');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
