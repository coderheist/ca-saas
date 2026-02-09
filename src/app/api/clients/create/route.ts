// ===========================================
// API Route: Create Client
// ===========================================
// POST /api/clients/create
// Creates a new client for the firm
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { 
  createClient, 
  CreateClientSchema, 
  ClientError 
} from '@/domain/client';
import { enforceCanCreateClient } from '@/domain/client/client.policy';
import { requireAuthenticatedSession, getCorrelationId } from '@/infrastructure/auth/session';
import { isClientManagementEnabled } from '@/infrastructure/feature-flags/client-management.flag';
import { logger } from '@/infrastructure/logging/logger';

export async function POST(request: NextRequest) {
  const correlationId = getCorrelationId();
  const log = logger.child({
    module: 'client',
    action: 'API_CREATE_CLIENT',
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
    log.info({ userId: session.userId, firmId: session.firmId }, 'Create client request');

    // Enforce permission
    enforceCanCreateClient(session.role);

    // Parse and validate request body
    const body = await request.json();
    const validation = CreateClientSchema.safeParse(body);

    if (!validation.success) {
      log.warn({ errors: validation.error.errors }, 'Validation failed');
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.errors },
        { status: 400 }
      );
    }

    // Create client
    const result = await createClient(
      session.firmId,
      validation.data,
      correlationId
    );

    log.info({ clientId: result.clientId }, 'Client created');

    return NextResponse.json(result, { status: 201 });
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

    log.error({ error }, 'Unexpected error creating client');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
