// ===========================================
// API Route: List GST Returns
// ===========================================
// GET /api/gst-returns/list
// Lists GST returns with filters
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import {
  listReturns,
  ListGSTReturnsSchema,
  GSTReturnError,
} from '@/domain/gst-return';
import { canViewAllReturns, isStaffRole } from '@/domain/gst-return/gst-return.policy';
import { requireAuthenticatedSession, getCorrelationId } from '@/infrastructure/auth/session';
import { isGSTReturnTrackingEnabled } from '@/infrastructure/feature-flags/gst-return.flag';
import { logger } from '@/infrastructure/logging/logger';

export async function GET(request: NextRequest) {
  const correlationId = getCorrelationId();
  const log = logger.child({
    module: 'gst-return',
    action: 'API_LIST_RETURNS',
    correlationId,
  });

  try {
    // Check feature flag
    if (!isGSTReturnTrackingEnabled()) {
      log.warn('GST return tracking disabled');
      return NextResponse.json(
        { error: 'Service temporarily unavailable' },
        { status: 503 }
      );
    }

    // Require authenticated session with firm
    const session = await requireAuthenticatedSession();
    log.info({ userId: session.userId, firmId: session.firmId }, 'List returns request');

    // Parse query parameters
    const { searchParams } = new URL(request.url);
    const queryParams = {
      clientId: searchParams.get('clientId') || undefined,
      returnType: searchParams.get('returnType') || undefined,
      status: searchParams.get('status') || undefined,
      period: searchParams.get('period') || undefined,
      financialYear: searchParams.get('financialYear') || undefined,
      page: searchParams.get('page') || '1',
      limit: searchParams.get('limit') || '20',
    };

    const validation = ListGSTReturnsSchema.safeParse(queryParams);

    if (!validation.success) {
      log.warn({ errors: validation.error.errors }, 'Validation failed');
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.errors },
        { status: 400 }
      );
    }

    // Staff can only see returns for assigned clients
    const assignedToUserId = isStaffRole(session.role) && !canViewAllReturns(session.role)
      ? session.userId
      : null;

    // List returns
    const result = await listReturns(
      session.firmId,
      validation.data,
      assignedToUserId,
      correlationId
    );

    log.info({ total: result.total }, 'Returns listed');

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof GSTReturnError) {
      log.warn({ error: error.message, code: error.code }, 'GST return error');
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

    log.error({ error }, 'Unexpected error listing returns');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
