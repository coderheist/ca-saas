// ===========================================
// API Route - Entity Audit Trail
// ===========================================
// Get audit trail for a specific entity
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import { 
  getEntityAuditTrail, 
  canViewAuditLogs,
  getActionSeverity, 
  getActionCategory,
  type AuditEntityType,
} from '@/domain/audit';
import { logger } from '@/infrastructure/logging/logger';
import { generateCorrelationId } from '@/infrastructure/logging/correlation';

export const dynamic = 'force-dynamic';

const VALID_ENTITY_TYPES: AuditEntityType[] = [
  'USER',
  'FIRM',
  'MEMBER',
  'CLIENT',
  'COMPLIANCE_TASK',
  'GST_RETURN',
  'RECONCILIATION',
  'NOTICE',
  'DOCUMENT',
  'COMMUNICATION',
  'SUBSCRIPTION',
  'PAYMENT',
  'SETTINGS',
  'API_KEY',
  'SYSTEM',
];

export const GET = withAuth(async (request: NextRequest, { auth }) => {
  const correlationId = generateCorrelationId('audit');
  const log = logger.child({
    module: 'audit',
    action: 'GET_ENTITY_AUDIT_TRAIL',
    correlationId,
    firmId: auth.firmId,
    userId: auth.userId,
  });

  try {
    // Check permission
    if (!canViewAuditLogs(auth.firmRole as 'CA_OWNER' | 'CA_ADMIN' | 'CA_MANAGER' | 'CA_STAFF' | 'CLIENT_USER')) {
      log.warn('Unauthorized audit log access attempt');
      return NextResponse.json(
        {
          error: 'Access denied - insufficient permissions',
          code: 'PERMISSION_DENIED',
          correlationId,
        },
        { status: 403 }
      );
    }

    // Parse query parameters
    const { searchParams } = new URL(request.url);
    
    const entityType = searchParams.get('entityType') as AuditEntityType | null;
    const entityId = searchParams.get('entityId');

    // Validate required parameters
    if (!entityType || !entityId) {
      return NextResponse.json(
        {
          error: 'entityType and entityId are required',
          code: 'INVALID_REQUEST',
          correlationId,
        },
        { status: 400 }
      );
    }

    // Validate entity type
    if (!VALID_ENTITY_TYPES.includes(entityType)) {
      return NextResponse.json(
        {
          error: `Invalid entityType. Valid types: ${VALID_ENTITY_TYPES.join(', ')}`,
          code: 'INVALID_ENTITY_TYPE',
          correlationId,
        },
        { status: 400 }
      );
    }

    log.info({ entityType, entityId }, 'Fetching entity audit trail');

    const logs = await getEntityAuditTrail(auth.firmId, entityType, entityId);

    // Enrich with severity and category
    const enrichedLogs = logs.map(logEntry => ({
      ...logEntry,
      severity: getActionSeverity(logEntry.action),
      category: getActionCategory(logEntry.action),
    }));

    log.info({ entityType, entityId, count: enrichedLogs.length }, 'Entity audit trail retrieved');

    return NextResponse.json({
      entityType,
      entityId,
      logs: enrichedLogs,
      correlationId,
    });
  } catch (error) {
    log.error({ error }, 'Failed to get entity audit trail');
    return NextResponse.json(
      {
        error: 'Failed to retrieve entity audit trail',
        code: 'INTERNAL_ERROR',
        correlationId,
      },
      { status: 500 }
    );
  }
});
