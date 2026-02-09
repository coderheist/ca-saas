// ===========================================
// Reconciliation API - Execute
// ===========================================
// POST /api/reconciliation/execute
// Runs the reconciliation matching algorithm
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { reconciliationService } from '@/domain/reconciliation/reconciliation.service';
import { ReconciliationError } from '@/domain/reconciliation/reconciliation.types';
import { logger } from '@/infrastructure/logging/logger';

// Request validation schema
const executeSchema = z.object({
  runId: z.string().uuid('Invalid run ID'),
});

export async function POST(request: NextRequest) {
  try {
    // Authenticate
    const session = await getServerSession(authOptions);
    if (!session?.user?.firmId) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Parse and validate request body
    const body = await request.json();
    const validationResult = executeSchema.safeParse(body);
    
    if (!validationResult.success) {
      return NextResponse.json(
        { 
          error: 'Validation failed',
          details: validationResult.error.flatten().fieldErrors 
        },
        { status: 400 }
      );
    }

    const { runId } = validationResult.data;

    // Execute reconciliation
    const summary = await reconciliationService.executeReconciliation({
      runId,
      firmId: session.user.firmId,
      userId: session.user.id,
    });

    logger.info({
      module: 'reconciliation-api',
      action: 'EXECUTE',
      runId,
      firmId: session.user.firmId,
      matchedCount: summary.matchedCount,
      missingIn2bCount: summary.missingIn2bCount,
      missingInBooksCount: summary.missingInBooksCount,
      amountMismatchCount: summary.amountMismatchCount,
    }, 'Reconciliation executed');

    return NextResponse.json({
      success: true,
      data: summary,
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
      action: 'EXECUTE_ERROR',
      error: error instanceof Error ? error.message : 'Unknown error',
    }, 'Failed to execute reconciliation');

    return NextResponse.json(
      { error: 'Failed to execute reconciliation' },
      { status: 500 }
    );
  }
}
