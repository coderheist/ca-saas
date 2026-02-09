// ===========================================
// Dashboard Staff Load API
// ===========================================
// GET /api/dashboard/staff-load
// Returns staff workload (CA_OWNER only)
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import { getDashboardService, canViewStaffLoad } from '@/domain/dashboard';
import {
  isDashboardEnabled,
  isStaffWorkloadEnabled,
  getDashboardMaintenanceMessage,
} from '@/infrastructure/feature-flags/dashboard.flag';
import { logger } from '@/infrastructure/logging/logger';
import type { FirmRole } from '@/domain/identity/identity.types';

// ===========================================
// GET /api/dashboard/staff-load
// ===========================================

export const GET = withAuth(async (request: NextRequest, { auth }) => {
  const correlationId = request.headers.get('x-correlation-id') || crypto.randomUUID();
  
  // Feature flag check
  if (!isDashboardEnabled() || !isStaffWorkloadEnabled()) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'FEATURE_DISABLED',
          message: getDashboardMaintenanceMessage(),
        },
      },
      { status: 503 }
    );
  }
  
  // Role check - only CA_OWNER can access
  if (!canViewStaffLoad(auth.firmRole)) {
    logger.warn({
      module: 'dashboard',
      action: 'STAFF_LOAD_ACCESS_DENIED',
      firmId: auth.firmId,
      userId: auth.userId,
      role: auth.firmRole,
      correlationId,
    }, 'Staff load access denied');
    
    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'ACCESS_DENIED',
          message: 'Only firm owners can view staff workload',
        },
      },
      { status: 403 }
    );
  }
  
  try {
    const service = getDashboardService();
    
    const { staff, totalStaff, firmUtilization } = await service.getStaffWorkload({
      userId: auth.userId,
      firmId: auth.firmId,
      role: auth.firmRole as FirmRole,
    });
    
    logger.info({
      module: 'dashboard',
      action: 'API_STAFF_LOAD',
      firmId: auth.firmId,
      userId: auth.userId,
      staffCount: totalStaff,
      firmUtilization,
      correlationId,
    }, 'Staff load retrieved');
    
    return NextResponse.json({
      success: true,
      data: {
        staff,
        totalStaff,
        firmUtilization,
      },
    });
  } catch (error) {
    logger.error({
      module: 'dashboard',
      action: 'API_STAFF_LOAD_ERROR',
      firmId: auth.firmId,
      error: error instanceof Error ? error.message : 'Unknown error',
      correlationId,
    }, 'Failed to get staff load');
    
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
          message: 'Failed to load staff workload',
        },
      },
      { status: 500 }
    );
  }
});
