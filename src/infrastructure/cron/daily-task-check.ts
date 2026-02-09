// ===========================================
// Infrastructure - Daily Task Check Cron
// ===========================================
// Runs daily to mark overdue tasks
// Can be triggered via Vercel Cron or external scheduler
// ===========================================

import { markOverdueTasks } from '@/domain/compliance/task-lifecycle.service';
import { isDailyOverdueCheckEnabled } from '@/infrastructure/feature-flags/compliance.flag';
import { logger } from '@/infrastructure/logging/logger';
import { generateCorrelationId } from '@/infrastructure/auth/session';

/**
 * Daily task to check and mark overdue compliance tasks
 * This should be scheduled to run once per day (e.g., at midnight)
 * 
 * For Vercel, create an API route at /api/cron/daily-task-check
 * and configure vercel.json:
 * {
 *   "crons": [{
 *     "path": "/api/cron/daily-task-check",
 *     "schedule": "0 0 * * *"
 *   }]
 * }
 */
export async function runDailyTaskCheck(): Promise<{
  success: boolean;
  overdueUpdated: number;
  error?: string;
}> {
  const correlationId = generateCorrelationId();
  const log = logger.child({
    module: 'cron',
    action: 'DAILY_TASK_CHECK',
    correlationId,
  });

  log.info('Starting daily task check');

  try {
    // Check if feature is enabled
    if (!isDailyOverdueCheckEnabled()) {
      log.warn('Daily overdue check is disabled');
      return {
        success: true,
        overdueUpdated: 0,
      };
    }

    // Mark overdue tasks
    const result = await markOverdueTasks(correlationId);

    log.info({ overdueUpdated: result.updated }, 'Daily task check completed');

    return {
      success: true,
      overdueUpdated: result.updated,
    };
  } catch (error) {
    log.error({ error }, 'Daily task check failed');
    return {
      success: false,
      overdueUpdated: 0,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * Cron expression helpers for common schedules
 */
export const CronSchedules = {
  // Every day at midnight UTC
  DAILY_MIDNIGHT: '0 0 * * *',
  
  // Every day at 5:30 AM IST (midnight UTC)
  DAILY_5_30_AM_IST: '0 0 * * *',
  
  // Every hour
  HOURLY: '0 * * * *',
  
  // Every 6 hours
  EVERY_6_HOURS: '0 */6 * * *',
} as const;
