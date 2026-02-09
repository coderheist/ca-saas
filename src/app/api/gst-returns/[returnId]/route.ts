// ===========================================
// API Route: GST Return Detail & Delete
// ===========================================
// GET /api/gst-returns/[returnId] - Get return details
// DELETE /api/gst-returns/[returnId] - Delete draft return
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import {
  getReturnById,
  deleteGSTReturn,
  GSTReturnError,
} from '@/domain/gst-return';
import { requireAuthenticatedSession, getCorrelationId } from '@/infrastructure/auth/session';
import { isGSTReturnTrackingEnabled } from '@/infrastructure/feature-flags/gst-return.flag';
import { logger } from '@/infrastructure/logging/logger';

export async function GET(
  request: NextRequest,
  { params }: { params: { returnId: string } }
) {
  const correlationId = getCorrelationId();
  const log = logger.child({
    module: 'gst-return',
    action: 'API_GET_RETURN',
    returnId: params.returnId,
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
    log.info({ userId: session.userId, firmId: session.firmId }, 'Get return request');

    // Get return with proofs
    const gstReturn = await getReturnById(
      session.firmId,
      params.returnId,
      correlationId
    );

    log.info({ returnId: gstReturn.id }, 'Return retrieved');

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

    log.error({ error }, 'Unexpected error getting return');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// ===========================================
// DELETE - Soft delete GST return (Draft only)
// ===========================================
export async function DELETE(
  request: NextRequest,
  { params }: { params: { returnId: string } }
) {
  const correlationId = getCorrelationId();
  const log = logger.child({
    module: 'gst-return',
    action: 'API_DELETE_RETURN',
    returnId: params.returnId,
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
    log.info({ userId: session.userId, firmId: session.firmId }, 'Delete return request');

    // Delete the return (only works for DRAFT status)
    await deleteGSTReturn(
      session.firmId,
      params.returnId,
      correlationId
    );

    log.info({ returnId: params.returnId }, 'Return deleted');

    return NextResponse.json({
      success: true,
      message: 'GST return deleted successfully',
    });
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

    log.error({ error }, 'Unexpected error deleting return');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
