// ===========================================
// Communication Module - Reminder Policy Tests
// ===========================================
// Tests for reminder eligibility and decision logic
// ===========================================

import { describe, it, expect, beforeEach } from 'vitest';

// Mock types
interface ComplianceTask {
  id: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE';
  dueDate: Date | null;
  deletedAt: Date | null;
}

interface CommunicationSettings {
  remindersEnabled: boolean;
  maxRemindersPerTask: number;
  reminderIntervalDays: number;
  firstReminderDaysBefore: number;
  escalationEnabled: boolean;
  escalationAfterDays: number;
  quietHoursStart: number;
  quietHoursEnd: number;
}

interface ReminderContext {
  task: ComplianceTask;
  settings: CommunicationSettings;
  reminderCount: number;
  lastReminderAt: Date | null;
  escalationSentAt: Date | null;
}

// Dummy implementation for testing logic
function isTaskEligibleForReminder(
  task: ComplianceTask,
  settings: CommunicationSettings
): { eligible: boolean; reason: string } {
  if (!settings.remindersEnabled) {
    return { eligible: false, reason: 'Reminders are disabled' };
  }
  if (task.status !== 'PENDING') {
    return { eligible: false, reason: `Task status is ${task.status}` };
  }
  if (!task.dueDate) {
    return { eligible: false, reason: 'Task has no due date' };
  }
  if (task.deletedAt) {
    return { eligible: false, reason: 'Task is deleted' };
  }
  return { eligible: true, reason: 'Task is eligible' };
}

function isInQuietHours(settings: CommunicationSettings): boolean {
  const hour = new Date().getHours();
  if (settings.quietHoursStart > settings.quietHoursEnd) {
    // Overnight quiet hours (e.g., 20:00 to 08:00)
    return hour >= settings.quietHoursStart || hour < settings.quietHoursEnd;
  }
  return hour >= settings.quietHoursStart && hour < settings.quietHoursEnd;
}

function determineReminderAction(context: ReminderContext): {
  shouldSend: boolean;
  messageType: 'REMINDER' | 'ESCALATION';
  reason: string;
} {
  const { task, settings, reminderCount, escalationSentAt } = context;
  const now = new Date();
  const dueDate = task.dueDate!;
  const daysUntilDue = Math.ceil((dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  const isOverdue = daysUntilDue < 0;
  const daysOverdue = Math.abs(daysUntilDue);

  // Escalation logic
  if (isOverdue && settings.escalationEnabled && !escalationSentAt) {
    if (daysOverdue >= settings.escalationAfterDays) {
      return {
        shouldSend: true,
        messageType: 'ESCALATION',
        reason: `Task is ${daysOverdue} days overdue`,
      };
    }
  }

  // Max reminders check
  if (reminderCount >= settings.maxRemindersPerTask) {
    return {
      shouldSend: false,
      messageType: 'REMINDER',
      reason: `Max reminders (${settings.maxRemindersPerTask}) reached`,
    };
  }

  // First reminder check
  if (reminderCount === 0 && daysUntilDue <= settings.firstReminderDaysBefore) {
    return {
      shouldSend: true,
      messageType: 'REMINDER',
      reason: `First reminder - ${daysUntilDue} days until due`,
    };
  }

  return {
    shouldSend: false,
    messageType: 'REMINDER',
    reason: 'Not yet time for reminder',
  };
}

describe('Communication Reminder Policy - Unit Tests', () => {
  // Default settings
  const defaultSettings: CommunicationSettings = {
    remindersEnabled: true,
    maxRemindersPerTask: 5,
    reminderIntervalDays: 3,
    firstReminderDaysBefore: 5,
    escalationEnabled: true,
    escalationAfterDays: 1,
    quietHoursStart: 20,
    quietHoursEnd: 8,
  };

  // Default task
  const createTask = (overrides: Partial<ComplianceTask> = {}): ComplianceTask => ({
    id: 'task-1',
    status: 'PENDING',
    dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000), // 3 days from now
    deletedAt: null,
    ...overrides,
  });

  // ===========================================
  // Task Eligibility Tests
  // ===========================================

  describe('Task Eligibility', () => {
    it('should mark PENDING task with due date as eligible', () => {
      const task = createTask();
      const result = isTaskEligibleForReminder(task, defaultSettings);
      expect(result.eligible).toBe(true);
    });

    it('should reject task when reminders are disabled', () => {
      const task = createTask();
      const settings = { ...defaultSettings, remindersEnabled: false };
      const result = isTaskEligibleForReminder(task, settings);
      expect(result.eligible).toBe(false);
      expect(result.reason).toContain('disabled');
    });

    it('should reject IN_PROGRESS task', () => {
      const task = createTask({ status: 'IN_PROGRESS' });
      const result = isTaskEligibleForReminder(task, defaultSettings);
      expect(result.eligible).toBe(false);
      expect(result.reason).toContain('IN_PROGRESS');
    });

    it('should reject COMPLETED task', () => {
      const task = createTask({ status: 'COMPLETED' });
      const result = isTaskEligibleForReminder(task, defaultSettings);
      expect(result.eligible).toBe(false);
      expect(result.reason).toContain('COMPLETED');
    });

    it('should reject task without due date', () => {
      const task = createTask({ dueDate: null });
      const result = isTaskEligibleForReminder(task, defaultSettings);
      expect(result.eligible).toBe(false);
      expect(result.reason).toContain('no due date');
    });

    it('should reject deleted task', () => {
      const task = createTask({ deletedAt: new Date() });
      const result = isTaskEligibleForReminder(task, defaultSettings);
      expect(result.eligible).toBe(false);
      expect(result.reason).toContain('deleted');
    });
  });

  // ===========================================
  // Quiet Hours Tests
  // ===========================================

  describe('Quiet Hours', () => {
    it('should identify overnight quiet hours correctly', () => {
      // Settings: 20:00 to 08:00 (overnight)
      const settings = { ...defaultSettings, quietHoursStart: 20, quietHoursEnd: 8 };
      
      // Test logic without mocking time
      const isQuiet = (hour: number) => {
        if (settings.quietHoursStart > settings.quietHoursEnd) {
          return hour >= settings.quietHoursStart || hour < settings.quietHoursEnd;
        }
        return hour >= settings.quietHoursStart && hour < settings.quietHoursEnd;
      };

      expect(isQuiet(21)).toBe(true);  // 9 PM - quiet
      expect(isQuiet(3)).toBe(true);   // 3 AM - quiet
      expect(isQuiet(10)).toBe(false); // 10 AM - not quiet
      expect(isQuiet(18)).toBe(false); // 6 PM - not quiet
    });

    it('should identify daytime quiet hours correctly', () => {
      // Settings: 12:00 to 14:00 (lunch)
      const settings = { ...defaultSettings, quietHoursStart: 12, quietHoursEnd: 14 };
      
      const isQuiet = (hour: number) => {
        if (settings.quietHoursStart > settings.quietHoursEnd) {
          return hour >= settings.quietHoursStart || hour < settings.quietHoursEnd;
        }
        return hour >= settings.quietHoursStart && hour < settings.quietHoursEnd;
      };

      expect(isQuiet(13)).toBe(true);  // 1 PM - quiet
      expect(isQuiet(11)).toBe(false); // 11 AM - not quiet
      expect(isQuiet(15)).toBe(false); // 3 PM - not quiet
    });
  });

  // ===========================================
  // Reminder Decision Tests
  // ===========================================

  describe('Reminder Decision', () => {
    it('should trigger first reminder within window', () => {
      const task = createTask({
        dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000), // 3 days
      });
      const context: ReminderContext = {
        task,
        settings: defaultSettings,
        reminderCount: 0,
        lastReminderAt: null,
        escalationSentAt: null,
      };

      const decision = determineReminderAction(context);
      expect(decision.shouldSend).toBe(true);
      expect(decision.messageType).toBe('REMINDER');
    });

    it('should not trigger reminder when max reached', () => {
      const task = createTask();
      const context: ReminderContext = {
        task,
        settings: defaultSettings,
        reminderCount: 5, // Max reached
        lastReminderAt: new Date(),
        escalationSentAt: null,
      };

      const decision = determineReminderAction(context);
      expect(decision.shouldSend).toBe(false);
      expect(decision.reason).toContain('Max reminders');
    });

    it('should trigger escalation for overdue task', () => {
      const task = createTask({
        dueDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), // 2 days ago
      });
      const context: ReminderContext = {
        task,
        settings: defaultSettings,
        reminderCount: 2,
        lastReminderAt: new Date(),
        escalationSentAt: null,
      };

      const decision = determineReminderAction(context);
      expect(decision.shouldSend).toBe(true);
      expect(decision.messageType).toBe('ESCALATION');
    });

    it('should not send duplicate escalation', () => {
      const task = createTask({
        dueDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      });
      const context: ReminderContext = {
        task,
        settings: defaultSettings,
        reminderCount: 3,
        lastReminderAt: new Date(),
        escalationSentAt: new Date(), // Already escalated
      };

      const decision = determineReminderAction(context);
      // Should check max reminders instead
      expect(decision.messageType).toBe('REMINDER');
    });
  });

  // ===========================================
  // Daily Limit Tests
  // ===========================================

  describe('Daily Limits', () => {
    function checkDailyLimit(sentToday: number, maxDaily: number): boolean {
      return sentToday < maxDaily;
    }

    it('should allow sending when under daily limit', () => {
      expect(checkDailyLimit(10, 50)).toBe(true);
    });

    it('should block when daily limit reached', () => {
      expect(checkDailyLimit(50, 50)).toBe(false);
    });
  });

  // ===========================================
  // Client Throttle Tests
  // ===========================================

  describe('Client Throttle', () => {
    function checkClientThrottle(
      lastSentAt: Date | null,
      minHoursBetween: number
    ): boolean {
      if (!lastSentAt) return true;
      const hoursSince = (Date.now() - lastSentAt.getTime()) / (1000 * 60 * 60);
      return hoursSince >= minHoursBetween;
    }

    it('should allow first message to client', () => {
      expect(checkClientThrottle(null, 24)).toBe(true);
    });

    it('should allow message after throttle period', () => {
      const lastSent = new Date(Date.now() - 25 * 60 * 60 * 1000); // 25 hours ago
      expect(checkClientThrottle(lastSent, 24)).toBe(true);
    });

    it('should block message within throttle period', () => {
      const lastSent = new Date(Date.now() - 12 * 60 * 60 * 1000); // 12 hours ago
      expect(checkClientThrottle(lastSent, 24)).toBe(false);
    });
  });

  // ===========================================
  // Message Type Priority Tests
  // ===========================================

  describe('Message Type Priority', () => {
    const priorities: Record<string, number> = {
      ESCALATION: 100,
      URGENT_REMINDER: 80,
      REMINDER: 50,
      INFO: 20,
    };

    it('should prioritize ESCALATION highest', () => {
      expect(priorities.ESCALATION).toBeGreaterThan(priorities.URGENT_REMINDER);
      expect(priorities.ESCALATION).toBeGreaterThan(priorities.REMINDER);
    });

    it('should prioritize URGENT_REMINDER over REMINDER', () => {
      expect(priorities.URGENT_REMINDER).toBeGreaterThan(priorities.REMINDER);
    });

    it('should prioritize REMINDER over INFO', () => {
      expect(priorities.REMINDER).toBeGreaterThan(priorities.INFO);
    });
  });
});
