// ===========================================
// API Route: Get Client by ID
// ===========================================
// GET /api/clients/[clientId]
// Returns a single client with assignments
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { 
  getClientById,
  deleteClient,
  userHasAccessToClient,
  ClientError 
} from '@/domain/client';
import { canViewAllClients, isStaffRole, canDeleteClient } from '@/domain/client/client.policy';
import { requireAuthenticatedSession, getCorrelationId } from '@/infrastructure/auth/session';
import { isClientManagementEnabled } from '@/infrastructure/feature-flags/client-management.flag';
import { logger } from '@/infrastructure/logging/logger';

export async function GET(
  request: NextRequest,
  { params }: { params: { clientId: string } }
) {
  const correlationId = getCorrelationId();
  const { clientId } = params;
  const log = logger.child({
    module: 'client',
    action: 'API_GET_CLIENT',
    clientId,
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
    log.info({ userId: session.userId, firmId: session.firmId }, 'Get client request');

    // If staff role, check assignment
    if (isStaffRole(session.role) && !canViewAllClients(session.role)) {
      const hasAccess = await userHasAccessToClient(
        session.userId,
        session.firmId,
        clientId
      );
      if (!hasAccess) {
        log.warn('Staff does not have access to this client');
        return NextResponse.json(
          { error: 'You do not have access to this client' },
          { status: 403 }
        );
      }
    }

    // Get client (firmId from session ensures firm isolation)
    const client = await getClientById(
      session.firmId,
      clientId,
      correlationId
    );

    log.info({ clientId }, 'Client retrieved');

    return NextResponse.json(client);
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

    log.error({ error }, 'Unexpected error getting client');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// ===========================================
// DELETE - Soft delete client
// ===========================================
export async function DELETE(
  request: NextRequest,
  { params }: { params: { clientId: string } }
) {
  const correlationId = getCorrelationId();
  const { clientId } = params;
  const log = logger.child({
    module: 'client',
    action: 'API_DELETE_CLIENT',
    clientId,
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
    log.info({ userId: session.userId, firmId: session.firmId }, 'Delete client request');

    // Check permission - only CA_OWNER and CA_PARTNER can delete
    if (!canDeleteClient(session.role)) {
      log.warn({ role: session.role }, 'User does not have permission to delete clients');
      return NextResponse.json(
        { error: 'You do not have permission to delete clients' },
        { status: 403 }
      );
    }

    // Soft delete the client
    await deleteClient(session.firmId, clientId, correlationId);

    log.info({ clientId }, 'Client deleted');

    return NextResponse.json({
      success: true,
      message: 'Client deleted successfully',
    });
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

    log.error({ error }, 'Unexpected error deleting client');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
