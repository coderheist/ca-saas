// ===========================================
// API Route: List Clients
// ===========================================
// GET /api/clients/list
// Lists clients for the firm (filtered by role)
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { 
  listClients, 
  ListClientsQuerySchema,
  ClientError 
} from '@/domain/client';
import { canViewAllClients, isStaffRole } from '@/domain/client/client.policy';
import { requireAuthenticatedSession, getCorrelationId } from '@/infrastructure/auth/session';
import { isClientManagementEnabled } from '@/infrastructure/feature-flags/client-management.flag';
import { logger } from '@/infrastructure/logging/logger';

export async function GET(request: NextRequest) {
  const correlationId = getCorrelationId();
  const log = logger.child({
    module: 'client',
    action: 'API_LIST_CLIENTS',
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
    log.info({ userId: session.userId, firmId: session.firmId }, 'List clients request');

    // Parse query parameters
    const { searchParams } = new URL(request.url);
    const queryParams = {
      search: searchParams.get('search') || undefined,
      status: searchParams.get('status') || undefined,
      page: searchParams.get('page') || '1',
      limit: searchParams.get('limit') || '20',
    };

    const validation = ListClientsQuerySchema.safeParse(queryParams);

    if (!validation.success) {
      log.warn({ errors: validation.error.errors }, 'Validation failed');
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.errors },
        { status: 400 }
      );
    }

    // Determine if user should only see assigned clients
    // CA_STAFF can only see clients assigned to them
    const assignedToUserId = isStaffRole(session.role) && !canViewAllClients(session.role)
      ? session.userId
      : null;

    // List clients
    const result = await listClients(
      session.firmId,
      validation.data,
      assignedToUserId,
      correlationId
    );

    log.info({ total: result.total }, 'Clients listed');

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

    log.error({ error }, 'Unexpected error listing clients');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
