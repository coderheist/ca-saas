// ===========================================
// Reconciliation API - Create Run
// ===========================================
// POST /api/reconciliation/create-run
// Creates a new reconciliation run for a client
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { reconciliationService } from '@/domain/reconciliation/reconciliation.service';
import { ReconciliationError } from '@/domain/reconciliation/reconciliation.types';
import { logger } from '@/infrastructure/logging/logger';

// Request validation schema
const createRunSchema = z.object({
  clientId: z.string().uuid('Invalid client ID'),
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Period must be in YYYY-MM format'),
  tolerancePercent: z.number().min(0).max(10).optional(),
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
    const validationResult = createRunSchema.safeParse(body);
    
    if (!validationResult.success) {
      return NextResponse.json(
        { 
          error: 'Validation failed',
          details: validationResult.error.flatten().fieldErrors 
        },
        { status: 400 }
      );
    }

    const { clientId, period, tolerancePercent } = validationResult.data;

    // Create reconciliation run
    const run = await reconciliationService.createRun({
      firmId: session.user.firmId,
      clientId,
      period,
      createdBy: session.user.id,
      tolerancePercent,
    });

    logger.info({
      module: 'reconciliation-api',
      action: 'CREATE_RUN',
      runId: run.id,
      firmId: session.user.firmId,
      clientId,
      period,
    }, 'Reconciliation run created via API');

    return NextResponse.json({
      success: true,
      data: run,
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
      action: 'CREATE_RUN_ERROR',
      error: error instanceof Error ? error.message : 'Unknown error',
    }, 'Failed to create reconciliation run');

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
