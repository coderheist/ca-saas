// ===========================================
// Dashboard Priorities API
// ===========================================
// GET /api/dashboard/priorities
// Returns risk-ranked action list
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import { getDashboardService, DashboardQuerySchema } from '@/domain/dashboard';
import {
  isDashboardEnabled,
  isPrioritiesEnabled,
  getDashboardMaintenanceMessage,
  getMaxPriorityItems,
} from '@/infrastructure/feature-flags/dashboard.flag';
import { logger } from '@/infrastructure/logging/logger';
import type { FirmRole } from '@/domain/identity/identity.types';

// ===========================================
// GET /api/dashboard/priorities
// ===========================================

export const GET = withAuth(async (request: NextRequest, { auth }) => {
  const correlationId = request.headers.get('x-correlation-id') || crypto.randomUUID();
  
  // Feature flag check
  if (!isDashboardEnabled() || !isPrioritiesEnabled()) {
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
  
  try {
    // Parse query parameters
    const { searchParams } = new URL(request.url);
    const rawQuery = {
      limit: searchParams.get('limit') || getMaxPriorityItems(),
      urgency: searchParams.get('urgency') || undefined,
      category: searchParams.get('category') || undefined,
      clientId: searchParams.get('clientId') || undefined,
    };
    
    // Validate with Zod
    const queryResult = DashboardQuerySchema.safeParse(rawQuery);
    if (!queryResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'INVALID_QUERY',
            message: 'Invalid query parameters',
            details: queryResult.error.flatten().fieldErrors,
          },
        },
        { status: 400 }
      );
    }
    
    const service = getDashboardService();
    
    const { priorities, totalCount } = await service.getPriorities(
      {
        userId: auth.userId,
        firmId: auth.firmId,
        role: auth.firmRole as FirmRole,
      },
      queryResult.data
    );
    
    logger.info({
      module: 'dashboard',
      action: 'API_PRIORITIES',
      firmId: auth.firmId,
      userId: auth.userId,
      priorityCount: priorities.length,
      totalCount,
      correlationId,
    }, 'Priorities retrieved');
    
    return NextResponse.json({
      success: true,
      data: {
        priorities,
        totalCount,
        lastUpdatedAt: new Date(),
      },
    });
  } catch (error) {
    logger.error({
      module: 'dashboard',
      action: 'API_PRIORITIES_ERROR',
      firmId: auth.firmId,
      error: error instanceof Error ? error.message : 'Unknown error',
      correlationId,
    }, 'Failed to get priorities');
    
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
          message: 'Failed to load priorities',
        },
      },
      { status: 500 }
    );
  }
});
