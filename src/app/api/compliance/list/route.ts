// ===========================================
// API Route: List Compliance Tasks
// ===========================================
// GET /api/compliance/list
// Lists compliance tasks with filters
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { 
  listTasks,
  ListTasksSchema,
  ComplianceError,
} from '@/domain/compliance';
import { canViewAllTasks, isStaffRole } from '@/domain/compliance/compliance.policy';
import { requireAuthenticatedSession, getCorrelationId } from '@/infrastructure/auth/session';
import { isComplianceEngineEnabled } from '@/infrastructure/feature-flags/compliance.flag';
import { logger } from '@/infrastructure/logging/logger';

export async function GET(request: NextRequest) {
  const correlationId = getCorrelationId();
  const log = logger.child({
    module: 'compliance',
    action: 'API_LIST_TASKS',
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
    log.info({ userId: session.userId, firmId: session.firmId }, 'List tasks request');

    // Parse query parameters
    const { searchParams } = new URL(request.url);
    const queryParams = {
      clientId: searchParams.get('clientId') || undefined,
      status: searchParams.get('status') || undefined,
      taskType: searchParams.get('taskType') || undefined,
      fromDate: searchParams.get('fromDate') || undefined,
      toDate: searchParams.get('toDate') || undefined,
      page: searchParams.get('page') || '1',
      limit: searchParams.get('limit') || '50',
    };

    const validation = ListTasksSchema.safeParse(queryParams);

    if (!validation.success) {
      log.warn({ errors: validation.error.errors }, 'Validation failed');
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.errors },
        { status: 400 }
      );
    }

    // Staff can only see tasks for assigned clients
    const assignedToUserId = isStaffRole(session.role) && !canViewAllTasks(session.role)
      ? session.userId
      : null;

    // List tasks
    const result = await listTasks(
      session.firmId,
      validation.data,
      assignedToUserId,
      correlationId
    );

    log.info({ total: result.total }, 'Tasks listed');

    return NextResponse.json(result);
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

    log.error({ error }, 'Unexpected error listing tasks');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
