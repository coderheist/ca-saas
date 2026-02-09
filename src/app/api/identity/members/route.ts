// ===========================================
// API Route: List Members
// ===========================================
// GET /api/identity/members - List all firm members
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { getFirmMembers, IdentityError } from '@/domain/identity';
import { requireAuthenticatedSession, getCorrelationId } from '@/infrastructure/auth/session';
import { isIdentityModuleEnabled } from '@/infrastructure/feature-flags/identity.flag';
import { logger } from '@/infrastructure/logging/logger';

export async function GET(request: NextRequest) {
  const correlationId = getCorrelationId();
  const log = logger.child({
    module: 'identity',
    action: 'API_LIST_MEMBERS',
    correlationId,
  });

  try {
    // Check feature flag
    if (!isIdentityModuleEnabled()) {
      log.warn('Identity module disabled');
      return NextResponse.json(
        { error: 'Service temporarily unavailable' },
        { status: 503 }
      );
    }

    // Require authenticated session with firm
    const session = await requireAuthenticatedSession();
    log.info({ userId: session.userId, firmId: session.firmId }, 'List members request');

    // Get all firm members
    const members = await getFirmMembers(session.firmId, correlationId);

    log.info({ count: members.length }, 'Members retrieved');

    return NextResponse.json({
      members: members.map((m) => ({
        id: m.id,
        userId: m.userId,
        role: m.role,
        isActive: m.isActive,
        invitedAt: m.invitedAt,
        joinedAt: m.joinedAt,
        user: m.user,
      })),
      total: members.length,
    });
  } catch (error) {
    if (error instanceof IdentityError) {
      log.warn({ code: error.code, message: error.message }, 'Domain error');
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

    log.error({ error }, 'Unexpected error listing members');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
