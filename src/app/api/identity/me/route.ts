// ===========================================
// API Route: Current User (Me)
// ===========================================
// GET /api/identity/me
// Returns the current user's information and firm context
// ===========================================

import { NextResponse } from 'next/server';
import { getCurrentUser, IdentityError } from '@/domain/identity';
import { requireAuthentication, getCorrelationId } from '@/infrastructure/auth/session';
import { isIdentityModuleEnabled } from '@/infrastructure/feature-flags/identity.flag';
import { logger } from '@/infrastructure/logging/logger';

export async function GET() {
  const correlationId = getCorrelationId();
  const log = logger.child({ 
    module: 'identity', 
    action: 'API_GET_ME', 
    correlationId 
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

    // Require authentication
    const session = await requireAuthentication();
    log.debug({ userId: session.userId }, 'Get current user request');

    // Call domain service
    const user = await getCurrentUser(session.userId, correlationId);

    if (!user) {
      log.warn({ userId: session.userId }, 'User not found');
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      );
    }

    log.debug({ userId: user.userId, hasFirm: !!user.firmId }, 'User retrieved');

    return NextResponse.json(user);
  } catch (error) {
    // Handle domain errors
    if (error instanceof IdentityError) {
      log.warn({ code: error.code, message: error.message }, 'Domain error');
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }

    // Handle auth errors
    if (error instanceof Error && error.message === 'Authentication required') {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    // Handle unexpected errors
    log.error({ error }, 'Unexpected error');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
