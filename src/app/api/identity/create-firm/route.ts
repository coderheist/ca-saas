// ===========================================
// API Route: Create Firm
// ===========================================
// POST /api/identity/create-firm
// Creates a new firm for the authenticated user
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { createFirm, CreateFirmSchema, IdentityError } from '@/domain/identity';
import { requireAuthentication, getCorrelationId } from '@/infrastructure/auth/session';
import { isIdentityModuleEnabled } from '@/infrastructure/feature-flags/identity.flag';
import { logger } from '@/infrastructure/logging/logger';

export async function POST(request: NextRequest) {
  const correlationId = getCorrelationId();
  const log = logger.child({ 
    module: 'identity', 
    action: 'API_CREATE_FIRM', 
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
    log.info({ userId: session.userId }, 'Create firm request received');

    // Parse and validate request body
    const body = await request.json();
    const validation = CreateFirmSchema.safeParse(body);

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
    const result = await createFirm(
      session.userId,
      validation.data,
      correlationId
    );

    log.info({ firmId: result.firmId }, 'Firm created/retrieved successfully');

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
