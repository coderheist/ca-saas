// ===========================================
// Reconciliation API - List Runs
// ===========================================
// GET /api/reconciliation/list
// Lists reconciliation runs for the firm
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { reconciliationService } from '@/domain/reconciliation/reconciliation.service';
import { ReconciliationRunStatus } from '@/domain/reconciliation/reconciliation.types';
import { logger } from '@/infrastructure/logging/logger';

export async function GET(request: NextRequest) {
  try {
    // Authenticate
    const session = await getServerSession(authOptions);
    if (!session?.user?.firmId) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Parse query parameters
    const { searchParams } = new URL(request.url);
    const clientId = searchParams.get('clientId') || undefined;
    const status = searchParams.get('status') as ReconciliationRunStatus | undefined;
    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = parseInt(searchParams.get('limit') || '20', 10);

    // Validate pagination
    const validPage = Math.max(1, page);
    const validLimit = Math.min(100, Math.max(1, limit));

    // List runs
    const result = await reconciliationService.listRuns({
      firmId: session.user.firmId,
      clientId,
      status,
      page: validPage,
      limit: validLimit,
    });

    return NextResponse.json({
      success: true,
      data: {
        runs: result.runs,
        pagination: {
          page: validPage,
          limit: validLimit,
          total: result.total,
          totalPages: Math.ceil(result.total / validLimit),
        },
      },
    });

  } catch (error) {
    logger.error({
      module: 'reconciliation-api',
      action: 'LIST_RUNS_ERROR',
      error: error instanceof Error ? error.message : 'Unknown error',
    }, 'Failed to list reconciliation runs');

    return NextResponse.json(
      { error: 'Failed to list reconciliation runs' },
      { status: 500 }
    );
  }
}
