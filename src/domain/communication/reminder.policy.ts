// ===========================================
// Communication Domain - Reminder Policy
// ===========================================
// Rules that determine when reminders are eligible
// ===========================================

import { ComplianceTask, TaskStatus } from '@prisma/client';
import {
  ReminderContext,
  ReminderDecision,
  CommunicationSettingsData,
} from './communication.types';

// ===========================================
// Reminder Eligibility Rules
// ===========================================

/**
 * Check if a task is eligible for any reminder
 * This is the first gate - if false, no further checks needed
 */
export function isTaskEligibleForReminder(
  task: ComplianceTask,
  settings: CommunicationSettingsData
): { eligible: boolean; reason: string } {
  // Rule 1: Reminders must be enabled
  if (!settings.remindersEnabled) {
    return { eligible: false, reason: 'Reminders are disabled for this firm' };
  }

  // Rule 2: Task must be in PENDING status
  if (task.status !== TaskStatus.PENDING) {
    return { eligible: false, reason: `Task status is ${task.status}, not PENDING` };
  }

  // Rule 3: Task must have a due date
  if (!task.dueDate) {
    return { eligible: false, reason: 'Task has no due date' };
  }

  // Rule 4: Task must not be deleted
  if (task.deletedAt) {
    return { eligible: false, reason: 'Task is deleted' };
  }

  return { eligible: true, reason: 'Task is eligible for reminders' };
}

/**
 * Determine what type of reminder to send based on context
 */
export function determineReminderAction(context: ReminderContext): ReminderDecision {
  const { task, settings, reminderCount, lastReminderAt, escalationSentAt } = context;
  const now = new Date();
  const dueDate = new Date(task.dueDate);
  const daysUntilDue = Math.ceil((dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  const isOverdue = daysUntilDue < 0;
  const daysOverdue = isOverdue ? Math.abs(daysUntilDue) : 0;

  // Check quiet hours
  if (isInQuietHours(settings)) {
    return {
      shouldSend: false,
      messageType: 'REMINDER',
      reason: 'Currently in quiet hours',
    };
  }

  // ESCALATION: If overdue and escalation not sent
  if (isOverdue && settings.escalationEnabled && !escalationSentAt) {
    if (daysOverdue >= settings.escalationAfterDays) {
      return {
        shouldSend: true,
        messageType: 'ESCALATION',
        reason: `Task is ${daysOverdue} days overdue, sending escalation`,
      };
    }
  }

  // REMINDER: Check if we should send a standard reminder
  if (reminderCount >= settings.maxRemindersPerTask) {
    return {
      shouldSend: false,
      messageType: 'REMINDER',
      reason: `Max reminders (${settings.maxRemindersPerTask}) already sent`,
    };
  }

  // First reminder: Check if within window
  if (reminderCount === 0) {
    if (daysUntilDue <= settings.firstReminderDaysBefore) {
      return {
        shouldSend: true,
        messageType: 'REMINDER',
        reason: `First reminder - ${daysUntilDue} days until due`,
      };
    }
    return {
      shouldSend: false,
      messageType: 'REMINDER',
      reason: `Too early for first reminder (${daysUntilDue} days until due, threshold: ${settings.firstReminderDaysBefore})`,
    };
  }

  // Subsequent reminders: Check interval
  if (lastReminderAt) {
    const daysSinceLastReminder = Math.floor(
      (now.getTime() - lastReminderAt.getTime()) / (1000 * 60 * 60 * 24)
    );
    
    if (daysSinceLastReminder < settings.reminderIntervalDays) {
      return {
        shouldSend: false,
        messageType: 'REMINDER',
        reason: `Only ${daysSinceLastReminder} days since last reminder (interval: ${settings.reminderIntervalDays})`,
      };
    }
  }

  // All checks passed
  return {
    shouldSend: true,
    messageType: 'REMINDER',
    reason: `Reminder ${reminderCount + 1} of ${settings.maxRemindersPerTask}`,
  };
}

// ===========================================
// Time-Based Rules
// ===========================================

/**
 * Check if current time is within quiet hours
 */
export function isInQuietHours(settings: CommunicationSettingsData): boolean {
  const now = new Date();
  const currentHour = now.getHours();
  
  const { quietHoursStart, quietHoursEnd } = settings;
  
  // Handle overnight quiet hours (e.g., 20:00 to 08:00)
  if (quietHoursStart > quietHoursEnd) {
    return currentHour >= quietHoursStart || currentHour < quietHoursEnd;
  }
  
  // Same-day quiet hours (e.g., 14:00 to 17:00)
  return currentHour >= quietHoursStart && currentHour < quietHoursEnd;
}

/**
 * Calculate the next earliest time a reminder can be sent
 */
export function getNextReminderTime(settings: CommunicationSettingsData): Date {
  const now = new Date();
  
  if (!isInQuietHours(settings)) {
    return now;
  }
  
  // Wait until quiet hours end
  const nextTime = new Date(now);
  nextTime.setHours(settings.quietHoursEnd, 0, 0, 0);
  
  // If quiet hours end is before current time, it's the next day
  if (nextTime <= now) {
    nextTime.setDate(nextTime.getDate() + 1);
  }
  
  return nextTime;
}

// ===========================================
// Throttling Rules
// ===========================================

/**
 * Check if firm has hit daily sending limits
 */
export function checkDailyLimit(
  sentToday: number,
  maxDailyLimit: number = 100
): { allowed: boolean; remaining: number } {
  return {
    allowed: sentToday < maxDailyLimit,
    remaining: Math.max(0, maxDailyLimit - sentToday),
  };
}

/**
 * Check if client has received too many messages recently
 */
export function checkClientThrottle(
  messagesLast7Days: number,
  maxPerWeek: number = 10
): { allowed: boolean; reason?: string } {
  if (messagesLast7Days >= maxPerWeek) {
    return {
      allowed: false,
      reason: `Client has received ${messagesLast7Days} messages in the last 7 days (max: ${maxPerWeek})`,
    };
  }
  return { allowed: true };
}
