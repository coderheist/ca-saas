// ===========================================
// API Route: Invite Member
// ===========================================
// POST /api/identity/invite-member
// Invites a new member to the firm
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { inviteMember, InviteMemberSchema, IdentityError } from '@/domain/identity';
import { requireAuthenticatedSession, getCorrelationId } from '@/infrastructure/auth/session';
import { isIdentityModuleEnabled } from '@/infrastructure/feature-flags/identity.flag';
import { logger } from '@/infrastructure/logging/logger';

export async function POST(request: NextRequest) {
  const correlationId = getCorrelationId();
  const log = logger.child({ 
    module: 'identity', 
    action: 'API_INVITE_MEMBER', 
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

    // Require authenticated session with firm
    const session = await requireAuthenticatedSession();
    log.info({ userId: session.userId, firmId: session.firmId }, 'Invite member request received');

    // Parse and validate request body
    const body = await request.json();
    const validation = InviteMemberSchema.safeParse(body);

    if (!validation.success) {
      log.warn({ errors: validation.error.errors }, 'Validation failed');
      return NextResponse.json(
        { 
          error: 'Validation failed', 
          details: validation.error.errors 
        },
        { status: 400 }
      );
    }

    // Call domain service
    const result = await inviteMember(
      session.firmId,
      session.role,
      validation.data,
      correlationId
    );

    log.info({ memberId: result.memberId, email: result.email }, 'Member invited successfully');

    return NextResponse.json(result, { status: 201 });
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
    if (error instanceof Error) {
      if (error.message === 'Authentication required') {
        return NextResponse.json(
          { error: 'Authentication required' },
          { status: 401 }
        );
      }
      if (error.message === 'Firm association required') {
        return NextResponse.json(
          { error: 'You must be a member of a firm to invite others' },
          { status: 403 }
        );
      }
    }

    // Handle unexpected errors
    log.error({ error }, 'Unexpected error');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
