// ===========================================
// Dashboard Summary API
// ===========================================
// GET /api/dashboard/summary
// Returns quick stats for the dashboard header
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import { getDashboardService } from '@/domain/dashboard';
import { isDashboardEnabled, getDashboardMaintenanceMessage } from '@/infrastructure/feature-flags/dashboard.flag';
import { logger } from '@/infrastructure/logging/logger';
import type { FirmRole } from '@/domain/identity/identity.types';

// ===========================================
// GET /api/dashboard/summary
// ===========================================

export const GET = withAuth(async (request: NextRequest, { auth }) => {
  const correlationId = request.headers.get('x-correlation-id') || crypto.randomUUID();
  
  // Feature flag check
  if (!isDashboardEnabled()) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'DASHBOARD_DISABLED',
          message: getDashboardMaintenanceMessage(),
        },
      },
      { status: 503 }
    );
  }
  
  try {
    const service = getDashboardService();
    
    const summary = await service.getSummary({
      userId: auth.userId,
      firmId: auth.firmId,
      role: auth.firmRole as FirmRole,
    });
    
    logger.info({
      module: 'dashboard',
      action: 'API_SUMMARY',
      firmId: auth.firmId,
      userId: auth.userId,
      correlationId,
    }, 'Dashboard summary retrieved');
    
    return NextResponse.json({
      success: true,
      data: summary,
    });
  } catch (error) {
    logger.error({
      module: 'dashboard',
      action: 'API_SUMMARY_ERROR',
      firmId: auth.firmId,
      error: error instanceof Error ? error.message : 'Unknown error',
      correlationId,
    }, 'Failed to get dashboard summary');
    
    if (error instanceof Error && error.name === 'DashboardAccessDeniedError') {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'ACCESS_DENIED',
            message: error.message,
          },
        },
        { status: 403 }
      );
    }
    
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Failed to load dashboard summary',
        },
      },
      { status: 500 }
    );
  }
});
