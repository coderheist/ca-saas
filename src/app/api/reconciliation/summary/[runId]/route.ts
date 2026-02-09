// ===========================================
// Reconciliation API - Get Summary
// ===========================================
// GET /api/reconciliation/summary/[runId]
// Gets reconciliation summary for a specific run
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { reconciliationService } from '@/domain/reconciliation/reconciliation.service';
import { ReconciliationError } from '@/domain/reconciliation/reconciliation.types';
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

    // Get summary
    const summary = await reconciliationService.getRunSummary(runId, session.user.firmId);

    if (!summary) {
      return NextResponse.json(
        { error: 'Reconciliation run not found' },
        { status: 404 }
      );
    }

    // ITC impact is included in summary (itcDifference field)
    const itcImpact = summary.status === 'COMPLETED' ? {
      booksItcAmount: summary.booksItcAmount,
      gstr2bItcAmount: summary.gstr2bItcAmount,
      itcDifference: summary.itcDifference,
    } : null;

    return NextResponse.json({
      success: true,
      data: {
        summary,
        itcImpact,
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
      action: 'GET_SUMMARY_ERROR',
      error: error instanceof Error ? error.message : 'Unknown error',
    }, 'Failed to get reconciliation summary');

    return NextResponse.json(
      { error: 'Failed to get reconciliation summary' },
      { status: 500 }
    );
  }
}
