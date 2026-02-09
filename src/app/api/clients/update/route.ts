// ===========================================
// API Route: Update Client
// ===========================================
// PATCH /api/clients/update
// Updates an existing client
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { 
  updateClient, 
  UpdateClientSchema,
  ClientError 
} from '@/domain/client';
import { enforceCanUpdateClient } from '@/domain/client/client.policy';
import { requireAuthenticatedSession, getCorrelationId } from '@/infrastructure/auth/session';
import { isClientManagementEnabled } from '@/infrastructure/feature-flags/client-management.flag';
import { logger } from '@/infrastructure/logging/logger';
import { z } from 'zod';

const UpdateRequestSchema = z.object({
  clientId: z.string().min(1, 'Client ID is required'),
}).merge(UpdateClientSchema);

export async function PATCH(request: NextRequest) {
  const correlationId = getCorrelationId();
  const log = logger.child({
    module: 'client',
    action: 'API_UPDATE_CLIENT',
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
    log.info({ userId: session.userId, firmId: session.firmId }, 'Update client request');

    // Enforce permission
    enforceCanUpdateClient(session.role);

    // Parse and validate request body
    const body = await request.json();
    const validation = UpdateRequestSchema.safeParse(body);

    if (!validation.success) {
      log.warn({ errors: validation.error.errors }, 'Validation failed');
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.errors },
        { status: 400 }
      );
    }

    const { clientId, ...updateData } = validation.data;

    // Update client (firmId from session, not request body!)
    const result = await updateClient(
      session.firmId,
      clientId,
      updateData,
      correlationId
    );

    log.info({ clientId }, 'Client updated');

    return NextResponse.json(result);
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

    log.error({ error }, 'Unexpected error updating client');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
