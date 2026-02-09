// ===========================================
// API Route - Single Audit Log
// ===========================================
// Get individual audit log entry
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import { getAuditLog, canViewAuditLogs, getActionSeverity, getActionCategory } from '@/domain/audit';
import { logger } from '@/infrastructure/logging/logger';
import { generateCorrelationId } from '@/infrastructure/logging/correlation';

export const dynamic = 'force-dynamic';

export const GET = withAuth(async (
  request: NextRequest,
  { params, auth }
) => {
  const correlationId = generateCorrelationId('audit');
  const log = logger.child({
    module: 'audit',
    action: 'GET_AUDIT_LOG',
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

    const resolvedParams = await params as Promise<{ id: string }>;
    const auditId = (await resolvedParams)?.id;

    if (!auditId) {
      return NextResponse.json(
        {
          error: 'Audit log ID is required',
          code: 'INVALID_REQUEST',
          correlationId,
        },
        { status: 400 }
      );
    }

    log.info({ auditId }, 'Fetching audit log');

    const auditLog = await getAuditLog(auth.firmId, auditId);

    if (!auditLog) {
      return NextResponse.json(
        {
          error: 'Audit log not found',
          code: 'NOT_FOUND',
          correlationId,
        },
        { status: 404 }
      );
    }

    // Enrich with severity and category
    const enrichedLog = {
      ...auditLog,
      severity: getActionSeverity(auditLog.action),
      category: getActionCategory(auditLog.action),
    };

    log.info({ auditId }, 'Audit log retrieved');

    return NextResponse.json({
      log: enrichedLog,
      correlationId,
    });
  } catch (error) {
    log.error({ error }, 'Failed to get audit log');
    return NextResponse.json(
      {
        error: 'Failed to retrieve audit log',
        code: 'INTERNAL_ERROR',
        correlationId,
      },
      { status: 500 }
    );
  }
});
