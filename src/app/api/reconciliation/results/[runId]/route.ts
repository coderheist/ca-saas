// ===========================================
// Reconciliation API - Get Results
// ===========================================
// GET /api/reconciliation/results/[runId]
// Gets reconciliation results for a specific run
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { reconciliationService } from '@/domain/reconciliation/reconciliation.service';
import { ReconciliationBucket, ReconciliationError } from '@/domain/reconciliation/reconciliation.types';
import { logger } from '@/infrastructure/logging/logger';

export async function GET(
  request: NextRequest,
  { params }: { params: { runId: string } }
) {
  try {
    // Authenticate
    const session = await getServerSession(authOptions);
    if (!session?.user?.firmId) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const { runId } = params;

    // Parse query parameters
    const { searchParams } = new URL(request.url);
    const bucket = searchParams.get('bucket') as ReconciliationBucket | undefined;
    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = parseInt(searchParams.get('limit') || '50', 10);

    // Validate pagination
    const validPage = Math.max(1, page);
    const validLimit = Math.min(200, Math.max(1, limit));

    // Get results
    const result = await reconciliationService.getResults({
      runId,
      firmId: session.user.firmId,
      bucket,
      page: validPage,
      limit: validLimit,
    });

    return NextResponse.json({
      success: true,
      data: {
        results: result.results,
        pagination: {
          page: validPage,
          limit: validLimit,
          total: result.total,
          totalPages: Math.ceil(result.total / validLimit),
        },
      },
    });

  } catch (error) {
    if (error instanceof ReconciliationError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: 400 }
      );
    }

    logger.error({
      module: 'reconciliation-api',
      action: 'GET_RESULTS_ERROR',
      error: error instanceof Error ? error.message : 'Unknown error',
    }, 'Failed to get reconciliation results');

    return NextResponse.json(
      { error: 'Failed to get reconciliation results' },
      { status: 500 }
    );
  }
}
