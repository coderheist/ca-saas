// ===========================================
// Cron Job - Reminder Runner
// ===========================================
// Runs daily to process automated reminders
// ===========================================

import { prisma } from '@/lib/prisma';
import { ReminderEngine } from '@/domain/communication/reminder.engine';
import { logger } from '@/infrastructure/logging/logger';
import { randomUUID } from 'crypto';

// Use any for dynamic model access
const db = prisma as any;

const BATCH_SIZE = 50;

export interface ReminderStats {
  processed: number;
  sent: number;
  skipped: number;
  errors: number;
}

/**
 * Main reminder runner function
 * Called by cron job to process all pending reminders
 */
export async function runDailyReminders(): Promise<ReminderStats> {
  const correlationId = randomUUID();
  const log = logger.child({
    module: 'cron',
    job: 'REMINDER_RUNNER',
    correlationId,
  });

  log.info('Starting daily reminder run');

  const stats: ReminderStats = {
    processed: 0,
    sent: 0,
    skipped: 0,
    errors: 0,
  };

  try {
    // Get all firms with clients that have pending tasks
    const firmsWithPendingTasks = await prisma.firm.findMany({
      where: {
        complianceTasks: {
          some: {
            status: { in: ['PENDING', 'IN_PROGRESS', 'OVERDUE'] },
          },
        },
      },
      select: {
        id: true,
      },
    });

    log.info({ firmCount: firmsWithPendingTasks.length }, 'Processing firms');

    // Process each firm
    for (const firm of firmsWithPendingTasks) {
      try {
        // Check if firm has reminders enabled
        const settings = db.communicationSettings
          ? await db.communicationSettings.findUnique({
              where: { firmId: firm.id },
            })
          : null;

        // Default to enabled if no settings
        const remindersEnabled = settings?.remindersEnabled ?? true;

        if (!remindersEnabled) {
          log.debug({ firmId: firm.id }, 'Reminders disabled for firm');
          continue;
        }

        const firmStats = await processFirmReminders(firm.id, correlationId, log);
        stats.processed += firmStats.processed;
        stats.sent += firmStats.sent;
        stats.skipped += firmStats.skipped;
        stats.errors += firmStats.errors;
      } catch (error) {
        log.error({ error, firmId: firm.id }, 'Error processing firm reminders');
        stats.errors++;
      }
    }

    log.info({ stats }, 'Daily reminder run completed');

    return stats;
  } catch (error) {
    log.error({ error }, 'Daily reminder run failed');
    throw error;
  }
}

/**
 * Process reminders for a single firm
 */
async function processFirmReminders(
  firmId: string,
  correlationId: string,
  log: ReturnType<typeof logger.child>
): Promise<ReminderStats> {
  const stats: ReminderStats = {
    processed: 0,
    sent: 0,
    skipped: 0,
    errors: 0,
  };

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Get settings or use defaults
  const settings = db.communicationSettings
    ? await db.communicationSettings.findUnique({ where: { firmId } })
    : null;

  const firstReminderDaysBefore = settings?.firstReminderDaysBefore ?? 5;
  const maxRemindersPerTask = settings?.maxRemindersPerTask ?? 3;

  // Calculate the date range for upcoming tasks
  const reminderDate = new Date(today);
  reminderDate.setDate(reminderDate.getDate() + firstReminderDaysBefore);

  // Get tasks that need reminders
  // 1. Tasks due within the reminder window
  const upcomingTasks = await prisma.complianceTask.findMany({
    where: {
      firmId,
      status: { in: ['PENDING', 'IN_PROGRESS'] },
      dueDate: {
        gte: today,
        lte: reminderDate,
      },
    },
    include: {
      client: {
        select: {
          id: true,
          businessName: true,
          email: true,
        },
      },
    },
    take: BATCH_SIZE,
  });

  // 2. Overdue tasks
  const overdueTasks = await prisma.complianceTask.findMany({
    where: {
      firmId,
      status: 'OVERDUE',
    },
    include: {
      client: {
        select: {
          id: true,
          businessName: true,
          email: true,
        },
      },
    },
    take: BATCH_SIZE,
  });

  const allTasks = [...upcomingTasks, ...overdueTasks];
  log.debug({ taskCount: allTasks.length, firmId }, 'Found tasks for reminders');

  // Process each task
  for (const task of allTasks) {
    stats.processed++;

    try {
      // Check reminder count
      const reminderCount = db.reminderTracker
        ? await db.reminderTracker.count({
            where: { taskId: task.id },
          })
        : 0;

      if (reminderCount >= maxRemindersPerTask) {
        stats.skipped++;
        continue;
      }

      // Send reminder via engine
      const engine = new ReminderEngine(firmId, correlationId);
      await engine.loadSettings();
      const result = await engine.processTask(task, task.client);

      if (result.sent) {
        stats.sent++;
      } else {
        stats.skipped++;
      }
    } catch (error) {
      log.error({ error, taskId: task.id }, 'Error processing task reminder');
      stats.errors++;
    }
  }

  return stats;
}

/**
 * Reset monthly AI credits for all firms
 */
export async function resetMonthlyAICredits(): Promise<void> {
  const log = logger.child({
    module: 'cron',
    job: 'RESET_AI_CREDITS',
  });

  try {
    if (!db.subscription) {
      log.warn('Subscription model not available');
      return;
    }

    // Reset AI credits for all subscriptions
    await db.subscription.updateMany({
      data: {
        aiCreditsUsed: 0,
      },
    });

    log.info('Monthly AI credits reset completed');
  } catch (error) {
    log.error({ error }, 'Failed to reset AI credits');
    throw error;
  }
}
