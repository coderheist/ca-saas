// ===========================================
// Billing API - Usage Details
// ===========================================
// GET /api/billing/usage
// Get detailed usage report
// ===========================================

import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import { getUsageReport } from '@/domain/billing';
import { logger } from '@/infrastructure/logging/logger';
import { randomUUID } from 'crypto';

export const dynamic = 'force-dynamic';

export const GET = withAuth(async (request, { auth }) => {
  const correlationId = randomUUID();
  const log = logger.child({
    module: 'api',
    route: 'billing/usage',
    correlationId,
  });

  try {
    const { searchParams } = new URL(request.url);
    const startDateParam = searchParams.get('startDate');
    const endDateParam = searchParams.get('endDate');

    const startDate = startDateParam ? new Date(startDateParam) : undefined;
    const endDate = endDateParam ? new Date(endDateParam) : undefined;

    const report = await getUsageReport(auth.firmId, startDate, endDate);

    log.info({ totalEvents: report.totalEvents }, 'Usage report generated');

    return NextResponse.json(report);
  } catch (error) {
    log.error({ error }, 'Failed to get usage report');
    return NextResponse.json(
      { error: 'Failed to get usage report' },
      { status: 500 }
    );
  }
});
