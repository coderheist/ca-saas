// ===========================================
// API Route - User Activity Audit Trail
// ===========================================
// Get all audit logs for a specific user
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import { 
  getUserActivity, 
  canViewAuditLogs,
  getActionSeverity, 
  getActionCategory,
} from '@/domain/audit';
import { logger } from '@/infrastructure/logging/logger';
import { generateCorrelationId } from '@/infrastructure/logging/correlation';

export const dynamic = 'force-dynamic';

export const GET = withAuth(async (request: NextRequest, { auth }) => {
  const correlationId = generateCorrelationId('audit');
  const log = logger.child({
    module: 'audit',
    action: 'GET_USER_ACTIVITY',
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
    
    const targetUserId = searchParams.get('userId');
    const limit = Math.min(500, Math.max(1, parseInt(searchParams.get('limit') || '100', 10)));

    // Validate required parameters
    if (!targetUserId) {
      return NextResponse.json(
        {
          error: 'userId is required',
          code: 'INVALID_REQUEST',
          correlationId,
        },
        { status: 400 }
      );
    }

    log.info({ targetUserId, limit }, 'Fetching user activity');

    const logs = await getUserActivity(auth.firmId, targetUserId, limit);

    // Enrich with severity and category
    const enrichedLogs = logs.map(logEntry => ({
      ...logEntry,
      severity: getActionSeverity(logEntry.action),
      category: getActionCategory(logEntry.action),
    }));

    // Group by date for easier display
    const groupedByDate = enrichedLogs.reduce((acc, logEntry) => {
      const date = new Date(logEntry.createdAt).toISOString().split('T')[0];
      if (!acc[date]) {
        acc[date] = [];
      }
      acc[date].push(logEntry);
      return acc;
    }, {} as Record<string, typeof enrichedLogs>);

    log.info({ targetUserId, count: enrichedLogs.length }, 'User activity retrieved');

    return NextResponse.json({
      userId: targetUserId,
      logs: enrichedLogs,
      groupedByDate,
      totalCount: enrichedLogs.length,
      correlationId,
    });
  } catch (error) {
    log.error({ error }, 'Failed to get user activity');
    return NextResponse.json(
      {
        error: 'Failed to retrieve user activity',
        code: 'INTERNAL_ERROR',
        correlationId,
      },
      { status: 500 }
    );
  }
});
