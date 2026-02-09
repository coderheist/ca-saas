// ===========================================
// API Route: Create GST Return
// ===========================================
// POST /api/gst-returns/create
// Creates a new GST return (DRAFT status)
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import {
  createGSTReturn,
  CreateGSTReturnSchema,
  GSTReturnError,
} from '@/domain/gst-return';
import { enforceCanCreateReturn } from '@/domain/gst-return/gst-return.policy';
import { requireAuthenticatedSession, getCorrelationId } from '@/infrastructure/auth/session';
import { isGSTReturnTrackingEnabled } from '@/infrastructure/feature-flags/gst-return.flag';
import { logger } from '@/infrastructure/logging/logger';

export async function POST(request: NextRequest) {
  const correlationId = getCorrelationId();
  const log = logger.child({
    module: 'gst-return',
    action: 'API_CREATE_RETURN',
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
    log.info({ userId: session.userId, firmId: session.firmId }, 'Create return request');

    // Enforce permission
    enforceCanCreateReturn(session.role);

    // Parse and validate request body
    const body = await request.json();
    const validation = CreateGSTReturnSchema.safeParse(body);

    if (!validation.success) {
      log.warn({ errors: validation.error.errors }, 'Validation failed');
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.errors },
        { status: 400 }
      );
    }

    // Create return
    const gstReturn = await createGSTReturn(
      session.firmId,
      session.userId,
      validation.data,
      correlationId
    );

    log.info({ returnId: gstReturn.id }, 'GST return created');

    return NextResponse.json({ return: gstReturn }, { status: 201 });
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

    log.error({ error }, 'Unexpected error creating return');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
