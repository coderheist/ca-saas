// ===========================================
// API Route: Get Firm Staff
// ===========================================
// GET /api/clients/staff
// Returns staff members for assignment dropdown
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { getFirmStaff, ClientError } from '@/domain/client';
import { requireAuthenticatedSession, getCorrelationId } from '@/infrastructure/auth/session';
import { isClientManagementEnabled } from '@/infrastructure/feature-flags/client-management.flag';
import { logger } from '@/infrastructure/logging/logger';

export async function GET(request: NextRequest) {
  const correlationId = getCorrelationId();
  const log = logger.child({
    module: 'client',
    action: 'API_GET_FIRM_STAFF',
    correlationId,
  });

  try {
    // Check feature flag
    if (!isClientManagementEnabled()) {
      log.warn('Client management module disabled');
      return NextResponse.json(
        { error: 'Service temporarily unavailable' },
        { status: 503 }
      );
    }

    // Require authenticated session with firm
    const session = await requireAuthenticatedSession();
    log.info({ userId: session.userId, firmId: session.firmId }, 'Get firm staff request');

    // Get staff members
    const staff = await getFirmStaff(session.firmId, correlationId);

    log.info({ count: staff.length }, 'Staff members retrieved');

    return NextResponse.json({ staff });
  } catch (error) {
    if (error instanceof ClientError) {
      log.warn({ error: error.message, code: error.code }, 'Client error');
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

    log.error({ error }, 'Unexpected error getting firm staff');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
