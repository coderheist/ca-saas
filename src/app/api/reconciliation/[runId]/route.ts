// ===========================================
// API Route: Reconciliation Run Management
// ===========================================
// GET /api/reconciliation/[runId] - Get run details
// DELETE /api/reconciliation/[runId] - Delete run
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { reconciliationService } from '@/domain/reconciliation/reconciliation.service';
import { ReconciliationError } from '@/domain/reconciliation/reconciliation.types';
import { requireAuthenticatedSession, getCorrelationId } from '@/infrastructure/auth/session';
import { isReconciliationModuleEnabled } from '@/infrastructure/feature-flags/reconciliation.flag';
import { logger } from '@/infrastructure/logging/logger';

// ===========================================
// GET - Get run details
// ===========================================
export async function GET(
  request: NextRequest,
  { params }: { params: { runId: string } }
) {
  const correlationId = getCorrelationId();
  const { runId } = params;
  const log = logger.child({
    module: 'reconciliation',
    action: 'API_GET_RUN',
    runId,
    correlationId,
  });

  try {
    // Check feature flag
    if (!isReconciliationModuleEnabled()) {
      log.warn('Reconciliation module disabled');
      return NextResponse.json(
        { error: 'Service temporarily unavailable' },
        { status: 503 }
      );
    }

    // Require authenticated session with firm
    const session = await requireAuthenticatedSession();
    log.info({ userId: session.userId, firmId: session.firmId }, 'Get run request');

    // Get run details
    const run = await reconciliationService.getRunById(runId, session.firmId);

    if (!run) {
      return NextResponse.json(
        { error: 'Reconciliation run not found', code: 'RUN_NOT_FOUND' },
        { status: 404 }
      );
    }

    log.info({ runId }, 'Run retrieved');

    return NextResponse.json({ run });
  } catch (error) {
    if (error instanceof ReconciliationError) {
      log.warn({ error: error.message, code: error.code }, 'Reconciliation error');
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: 400 }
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

    log.error({ error }, 'Unexpected error getting run');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// ===========================================
// DELETE - Delete reconciliation run
// ===========================================
export async function DELETE(
  request: NextRequest,
  { params }: { params: { runId: string } }
) {
  const correlationId = getCorrelationId();
  const { runId } = params;
  const log = logger.child({
    module: 'reconciliation',
    action: 'API_DELETE_RUN',
    runId,
    correlationId,
  });

  try {
    // Check feature flag
    if (!isReconciliationModuleEnabled()) {
      log.warn('Reconciliation module disabled');
      return NextResponse.json(
        { error: 'Service temporarily unavailable' },
        { status: 503 }
      );
    }

    // Require authenticated session with firm
    const session = await requireAuthenticatedSession();
    log.info({ userId: session.userId, firmId: session.firmId }, 'Delete run request');

    // Delete the run
    await reconciliationService.deleteRun(runId, session.firmId);

    log.info({ runId }, 'Run deleted');

    return NextResponse.json({
      success: true,
      message: 'Reconciliation run deleted successfully',
    });
  } catch (error) {
    if (error instanceof ReconciliationError) {
      log.warn({ error: error.message, code: error.code }, 'Reconciliation error');
      const statusCode = error.code === 'RUN_NOT_FOUND' ? 404 : 400;
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: statusCode }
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

    log.error({ error }, 'Unexpected error deleting run');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
