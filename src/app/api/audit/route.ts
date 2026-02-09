// ===========================================
// API Route - Audit Logs List
// ===========================================
// Read-only audit log viewer (CA_OWNER, CA_ADMIN only)
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import { listAuditLogs, canViewAuditLogs, getActionSeverity, getActionCategory } from '@/domain/audit';
import { logger } from '@/infrastructure/logging/logger';
import { generateCorrelationId } from '@/infrastructure/logging/correlation';

export const dynamic = 'force-dynamic';

export const GET = withAuth(async (request: NextRequest, { auth }) => {
  const correlationId = generateCorrelationId('audit');
  const log = logger.child({
    module: 'audit',
    action: 'LIST_AUDIT_LOGS',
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
    
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get('pageSize') || '50', 10)));
    
    // Build filters
    const actorUserId = searchParams.get('actorUserId') || undefined;
    const action = searchParams.get('action') || undefined;
    const entityType = searchParams.get('entityType') || undefined;
    const entityId = searchParams.get('entityId') || undefined;
    const severity = searchParams.get('severity') || undefined;
    const category = searchParams.get('category') || undefined;
    
    // Date range
    const startDate = searchParams.get('startDate') 
      ? new Date(searchParams.get('startDate')!) 
      : undefined;
    const endDate = searchParams.get('endDate') 
      ? new Date(searchParams.get('endDate')!) 
      : undefined;
    
    // Search term
    const search = searchParams.get('search') || undefined;

    log.info(
      { page, pageSize, filters: { actorUserId, action, entityType, entityId, severity, category } },
      'Fetching audit logs'
    );

    // Fetch from service
    const result = await listAuditLogs({
      firmId: auth.firmId,
      actorUserId,
      action: action as Parameters<typeof listAuditLogs>[0]['action'],
      entityType: entityType as Parameters<typeof listAuditLogs>[0]['entityType'],
      entityId,
      startDate,
      endDate,
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    // Enrich with severity and category
    const enrichedLogs = result.logs.map(logEntry => ({
      ...logEntry,
      severity: getActionSeverity(logEntry.action),
      category: getActionCategory(logEntry.action),
    }));

    // Filter by severity/category if requested (client-side filtering for now)
    let filteredLogs = enrichedLogs;
    if (severity) {
      filteredLogs = filteredLogs.filter(l => l.severity === severity);
    }
    if (category) {
      filteredLogs = filteredLogs.filter(l => l.category === category);
    }

    log.info({ count: filteredLogs.length }, 'Audit logs retrieved');

    return NextResponse.json({
      logs: filteredLogs,
      pagination: {
        page,
        pageSize,
        count: filteredLogs.length,
      },
      correlationId,
    });
  } catch (error) {
    log.error({ error }, 'Failed to list audit logs');
    return NextResponse.json(
      { 
        error: 'Failed to retrieve audit logs',
        code: 'INTERNAL_ERROR',
        correlationId,
      },
      { status: 500 }
    );
  }
});
