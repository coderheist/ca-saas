// ===========================================
// Billing Domain - Usage Tracker
// ===========================================
// Tracks and reports usage metrics for billing
// ===========================================

import { prisma } from '@/lib/prisma';
import { logger } from '@/infrastructure/logging/logger';
import { UsageType, UsageReport, UsageSummary } from './billing.types';
import { getPlanDefinition } from './plan.definitions';

// Use any to handle models that may not exist yet
const db = prisma as any;

// ===========================================
// Usage Tracking
// ===========================================

/**
 * Track a usage event
 */
export async function trackUsage(
  firmId: string,
  type: UsageType,
  quantity: number = 1,
  metadata?: Record<string, any>
): Promise<void> {
  const log = logger.child({
    module: 'billing',
    action: 'TRACK_USAGE',
    firmId,
    type,
    quantity,
  });

  try {
    if (!db.usageMetric) {
      log.warn('UsageMetric model not available');
      return;
    }

    await db.usageMetric.create({
      data: {
        firmId,
        metricType: type,
        value: quantity,
        metadata: metadata ? JSON.stringify(metadata) : null,
        recordedAt: new Date(),
      },
    });

    log.debug('Usage tracked');
  } catch (error) {
    log.error({ error }, 'Failed to track usage');
    // Don't throw - usage tracking should not break the app
  }
}

/**
 * Get usage summary for a firm
 */
export async function getUsageSummary(firmId: string): Promise<UsageSummary> {
  // Get subscription for limits
  const subscription = db.subscription 
    ? await db.subscription.findUnique({ where: { firmId } })
    : null;

  const plan = subscription?.plan || 'FREE';
  const limits = getPlanDefinition(plan).limits;

  // Start of current billing period
  const periodStart = subscription?.currentPeriodStart || getStartOfMonth();

  // Get counts - use defensive checks for models
  const clientCount = await prisma.client.count({
    where: { firmId, deletedAt: null },
  });
  
  const memberCount = await prisma.firmMember.count({
    where: { firmId, deletedAt: null },
  });

  // Get usage metrics if model exists
  let aiUsed = 0;
  let reconUsed = 0;

  if (db.usageMetric) {
    const [aiUsage, reconUsage] = await Promise.all([
      db.usageMetric.aggregate({
        where: {
          firmId,
          metricType: 'AI_ANALYSIS',
          recordedAt: { gte: periodStart },
        },
        _sum: { value: true },
      }),
      db.usageMetric.aggregate({
        where: {
          firmId,
          metricType: 'RECONCILIATION_RUN',
          recordedAt: { gte: periodStart },
        },
        _sum: { value: true },
      }),
    ]);
    aiUsed = aiUsage._sum.value || 0;
    reconUsed = reconUsage._sum.value || 0;
  }

  return {
    firmId,
    period: {
      start: periodStart,
      end: subscription?.currentPeriodEnd || getEndOfMonth(),
    },
    usage: {
      clients: {
        used: clientCount,
        limit: limits.clientsLimit,
        percentage: Math.min(100, (clientCount / limits.clientsLimit) * 100),
      },
      members: {
        used: memberCount,
        limit: limits.membersLimit,
        percentage: Math.min(100, (memberCount / limits.membersLimit) * 100),
      },
      aiCredits: {
        used: aiUsed,
        limit: limits.aiCreditsLimit,
        percentage: Math.min(100, (aiUsed / limits.aiCreditsLimit) * 100),
      },
      reconciliations: {
        used: reconUsed,
        limit: limits.reconRunsLimit,
        percentage: Math.min(100, (reconUsed / limits.reconRunsLimit) * 100),
      },
    },
  };
}

/**
 * Get detailed usage report for a firm
 */
export async function getUsageReport(
  firmId: string,
  startDate?: Date,
  endDate?: Date
): Promise<UsageReport> {
  const start = startDate || getStartOfMonth();
  const end = endDate || new Date();

  // Handle case where model doesn't exist
  if (!db.usageMetric) {
    return {
      firmId,
      period: { start, end },
      totalEvents: 0,
      byType: {},
      byDay: {},
      recentActivity: [],
    };
  }

  // Get all usage metrics
  const metrics = await db.usageMetric.findMany({
    where: {
      firmId,
      recordedAt: { gte: start, lte: end },
    },
    orderBy: { recordedAt: 'desc' },
  });

  // Group by type
  const byType: Record<string, number> = {};
  const byDay: Record<string, number> = {};

  for (const metric of metrics) {
    // Aggregate by type
    byType[metric.metricType] = (byType[metric.metricType] || 0) + metric.value;

    // Aggregate by day
    const day = metric.recordedAt.toISOString().split('T')[0];
    byDay[day] = (byDay[day] || 0) + metric.value;
  }

  return {
    firmId,
    period: { start, end },
    totalEvents: metrics.length,
    byType,
    byDay,
    recentActivity: metrics.slice(0, 20).map((m: any) => ({
      type: m.metricType,
      value: m.value,
      timestamp: m.recordedAt,
      metadata: m.metadata ? JSON.parse(m.metadata) : null,
    })),
  };
}

/**
 * Check if firm is approaching limits
 */
export async function checkApproachingLimits(firmId: string): Promise<string[]> {
  const summary = await getUsageSummary(firmId);
  const warnings: string[] = [];

  // Check each metric for 80% threshold
  const threshold = 80;

  if (summary.usage.clients.percentage >= threshold) {
    warnings.push(`You are approaching your client limit (${summary.usage.clients.used}/${summary.usage.clients.limit})`);
  }

  if (summary.usage.members.percentage >= threshold) {
    warnings.push(`You are approaching your team member limit (${summary.usage.members.used}/${summary.usage.members.limit})`);
  }

  if (summary.usage.aiCredits.percentage >= threshold) {
    warnings.push(`You are approaching your AI credits limit (${summary.usage.aiCredits.used}/${summary.usage.aiCredits.limit})`);
  }

  if (summary.usage.reconciliations.percentage >= threshold) {
    warnings.push(`You are approaching your reconciliation limit (${summary.usage.reconciliations.used}/${summary.usage.reconciliations.limit})`);
  }

  return warnings;
}

// ===========================================
// Daily Usage Aggregation (for analytics)
// ===========================================

/**
 * Aggregate daily usage for all firms (run via cron)
 */
export async function aggregateDailyUsage(): Promise<void> {
  const log = logger.child({
    module: 'billing',
    action: 'AGGREGATE_DAILY_USAGE',
  });

  try {
    if (!db.usageMetric) {
      log.warn('UsageMetric model not available');
      return;
    }

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(0, 0, 0, 0);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Get all firms with usage yesterday
    const metrics = await db.usageMetric.groupBy({
      by: ['firmId', 'metricType'],
      where: {
        recordedAt: { gte: yesterday, lt: today },
      },
      _sum: { value: true },
      _count: { _all: true },
    });

    log.info({ metricsCount: metrics.length }, 'Daily usage aggregated');

    // Store aggregated metrics (could be used for dashboards/reports)
    // For now, just log - could extend to store in a daily_usage table
  } catch (error) {
    log.error({ error }, 'Failed to aggregate daily usage');
  }
}

// ===========================================
// Helpers
// ===========================================

function getStartOfMonth(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

function getEndOfMonth(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
}
