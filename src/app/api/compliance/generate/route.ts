// ===========================================
// API Route: Generate Compliance Tasks
// ===========================================
// POST /api/compliance/generate
// Generates compliance tasks for clients
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { 
  generateTasksForFirm,
  GenerateTasksSchema,
  ComplianceError,
} from '@/domain/compliance';
import { enforceCanGenerateTasks } from '@/domain/compliance/compliance.policy';
import { requireAuthenticatedSession, getCorrelationId } from '@/infrastructure/auth/session';
import { isComplianceEngineEnabled } from '@/infrastructure/feature-flags/compliance.flag';
import { logger } from '@/infrastructure/logging/logger';

export async function POST(request: NextRequest) {
  const correlationId = getCorrelationId();
  const log = logger.child({
    module: 'compliance',
    action: 'API_GENERATE_TASKS',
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
    log.info({ userId: session.userId, firmId: session.firmId }, 'Generate tasks request');

    // Enforce permission
    enforceCanGenerateTasks(session.role);

    // Parse and validate request body
    const body = await request.json().catch(() => ({}));
    const validation = GenerateTasksSchema.safeParse(body);

    if (!validation.success) {
      log.warn({ errors: validation.error.errors }, 'Validation failed');
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.errors },
        { status: 400 }
      );
    }

    // Generate tasks
    const result = await generateTasksForFirm(
      session.firmId,
      validation.data.period,
      correlationId
    );

    log.info({ 
      tasksCreated: result.tasksCreated,
      clientsProcessed: result.clientsProcessed 
    }, 'Tasks generated');

    return NextResponse.json(result, { status: 201 });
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

    log.error({ error }, 'Unexpected error generating tasks');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
