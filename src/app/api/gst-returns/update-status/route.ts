// ===========================================
// API Route: Update GST Return Status
// ===========================================
// POST /api/gst-returns/update-status
// Updates return status (DRAFT → PREPARED → FILED)
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import {
  updateReturnStatus,
  UpdateGSTReturnStatusSchema,
  GSTReturnError,
} from '@/domain/gst-return';
import { enforceCanUpdateStatus } from '@/domain/gst-return/gst-return.policy';
import { requireAuthenticatedSession, getCorrelationId } from '@/infrastructure/auth/session';
import { isGSTReturnTrackingEnabled } from '@/infrastructure/feature-flags/gst-return.flag';
import { logger } from '@/infrastructure/logging/logger';

export async function POST(request: NextRequest) {
  const correlationId = getCorrelationId();
  const log = logger.child({
    module: 'gst-return',
    action: 'API_UPDATE_STATUS',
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
    log.info({ userId: session.userId, firmId: session.firmId }, 'Update status request');

    // Enforce permission
    enforceCanUpdateStatus(session.role);

    // Parse and validate request body
    const body = await request.json();
    const validation = UpdateGSTReturnStatusSchema.safeParse(body);

    if (!validation.success) {
      log.warn({ errors: validation.error.errors }, 'Validation failed');
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.errors },
        { status: 400 }
      );
    }

    // Update status
    const gstReturn = await updateReturnStatus(
      session.firmId,
      session.userId,
      validation.data,
      correlationId
    );

    log.info(
      { returnId: gstReturn.id, status: gstReturn.status },
      'Return status updated'
    );

    return NextResponse.json({ return: gstReturn });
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

    log.error({ error }, 'Unexpected error updating status');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
