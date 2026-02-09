// ===========================================
// Communication Domain - Reminder Engine
// ===========================================
// Orchestrates the reminder sending process
// ===========================================

import { prisma } from '@/lib/prisma';
import { logger } from '@/infrastructure/logging/logger';
import {
  ReminderContext,
  ReminderDecision,
  CommunicationSettingsData,
  DEFAULT_COMMUNICATION_SETTINGS,
  SendResult,
  MessageType,
} from './communication.types';
import {
  isTaskEligibleForReminder,
  determineReminderAction,
  checkDailyLimit,
  checkClientThrottle,
} from './reminder.policy';
import {
  buildReminderMessage,
  buildEscalationMessage,
} from './message.builder';
import { sendEmail } from '@/infrastructure/email/email.client';
import { randomUUID } from 'crypto';

// ===========================================
// Reminder Engine
// ===========================================

export class ReminderEngine {
  private firmId: string;
  private settings: CommunicationSettingsData;
  private correlationId: string;

  constructor(firmId: string, correlationId?: string) {
    this.firmId = firmId;
    this.settings = DEFAULT_COMMUNICATION_SETTINGS;
    this.correlationId = correlationId || randomUUID();
  }

  /**
   * Load firm's communication settings
   */
  async loadSettings(): Promise<void> {
    try {
      // Use dynamic access since model may not exist in Prisma yet
      const prismaAny = prisma as any;
      if (!prismaAny.communicationSettings) {
        return; // Model not available yet
      }

      const settings = await prismaAny.communicationSettings.findUnique({
        where: { firmId: this.firmId },
      });

      if (settings) {
        this.settings = {
          remindersEnabled: settings.remindersEnabled ?? true,
          maxRemindersPerTask: settings.maxRemindersPerTask ?? 5,
          reminderIntervalDays: settings.reminderIntervalDays ?? 3,
          firstReminderDaysBefore: settings.firstReminderDaysBefore ?? 5,
          escalationEnabled: settings.escalationEnabled ?? true,
          escalationAfterDays: settings.escalationAfterDays ?? 1,
          quietHoursStart: settings.quietHoursStart ?? 20,
          quietHoursEnd: settings.quietHoursEnd ?? 8,
          senderName: settings.senderName ?? 'CAFlow',
          replyToEmail: settings.replyToEmail ?? null,
        };
      }
    } catch {
      // Model doesn't exist yet, use defaults
    }
  }

  /**
   * Process all eligible tasks for a firm
   */
  async processAllTasks(): Promise<{
    processed: number;
    sent: number;
    skipped: number;
    failed: number;
  }> {
    const log = logger.child({
      module: 'communication',
      action: 'PROCESS_ALL_TASKS',
      firmId: this.firmId,
      correlationId: this.correlationId,
    });

    await this.loadSettings();

    if (!this.settings.remindersEnabled) {
      log.info('Reminders disabled for firm');
      return { processed: 0, sent: 0, skipped: 0, failed: 0 };
    }

    // Check daily limit
    const sentToday = await this.getSentTodayCount();
    const dailyCheck = checkDailyLimit(sentToday);
    if (!dailyCheck.allowed) {
      log.warn({ sentToday }, 'Daily limit reached');
      return { processed: 0, sent: 0, skipped: 0, failed: 0 };
    }

    // Get all pending tasks with due dates
    const tasks = await prisma.complianceTask.findMany({
      where: {
        firmId: this.firmId,
        status: 'PENDING',
        dueDate: { not: undefined },
        deletedAt: null,
      },
      include: {
        client: true,
      },
      take: 100, // Process in batches
    });

    log.info({ taskCount: tasks.length }, 'Found pending tasks');

    let processed = 0;
    let sent = 0;
    let skipped = 0;
    let failed = 0;

    for (const task of tasks) {
      processed++;
      
      try {
        const result = await this.processTask(task, task.client);
        
        if (result.sent) sent++;
        else if (result.skipped) skipped++;
        else if (result.failed) failed++;
      } catch (error) {
        failed++;
        log.error({ taskId: task.id, error }, 'Error processing task');
      }

      if (sent >= dailyCheck.remaining) {
        log.warn('Daily limit reached during processing');
        break;
      }
    }

    log.info({ processed, sent, skipped, failed }, 'Completed processing');
    return { processed, sent, skipped, failed };
  }

  /**
   * Process a single task for reminder eligibility
   */
  async processTask(
    task: any,
    client: any
  ): Promise<{ sent: boolean; skipped: boolean; failed: boolean }> {
    const log = logger.child({
      module: 'communication',
      action: 'PROCESS_TASK',
      taskId: task.id,
      correlationId: this.correlationId,
    });

    // Check basic eligibility
    const eligibility = isTaskEligibleForReminder(task, this.settings);
    if (!eligibility.eligible) {
      log.debug({ reason: eligibility.reason }, 'Task not eligible');
      return { sent: false, skipped: true, failed: false };
    }

    // Check client throttle
    const clientMessages = await this.getClientMessagesLast7Days(client.id);
    const throttleCheck = checkClientThrottle(clientMessages);
    if (!throttleCheck.allowed) {
      return { sent: false, skipped: true, failed: false };
    }

    // Get reminder tracker data
    const reminderData = await this.getReminderTracker(task.id);

    // Build context and determine action
    const context: ReminderContext = {
      task,
      client,
      reminderCount: reminderData?.reminderCount || 0,
      lastReminderAt: reminderData?.lastReminderAt || null,
      escalationSentAt: reminderData?.escalationSentAt || null,
      settings: this.settings,
    };

    const decision = determineReminderAction(context);
    if (!decision.shouldSend) {
      return { sent: false, skipped: true, failed: false };
    }

    // Send the message
    const result = await this.sendMessage(context, decision);
    
    if (result.success) {
      await this.updateTracking(task.id, decision.messageType);
      log.info({ messageType: decision.messageType }, 'Message sent');
      return { sent: true, skipped: false, failed: false };
    }

    log.error({ error: result.error }, 'Failed to send message');
    return { sent: false, skipped: false, failed: true };
  }

  /**
   * Manually trigger a reminder for a specific task
   */
  async triggerReminder(
    taskId: string,
    messageType: MessageType = 'REMINDER',
    correlationId?: string
  ): Promise<SendResult> {
    const log = logger.child({
      module: 'communication',
      action: 'TRIGGER_REMINDER',
      taskId,
      correlationId: correlationId || this.correlationId,
    });

    await this.loadSettings();

    // Get task with client
    const task = await prisma.complianceTask.findFirst({
      where: {
        id: taskId,
        deletedAt: null,
      },
      include: {
        client: true,
      },
    });

    if (!task) {
      return { success: false, error: 'Task not found' };
    }

    // Get reminder data
    const reminderData = await this.getReminderTracker(task.id);

    // Build context
    const context: ReminderContext = {
      task,
      client: task.client,
      reminderCount: reminderData?.reminderCount || 0,
      lastReminderAt: reminderData?.lastReminderAt || null,
      escalationSentAt: reminderData?.escalationSentAt || null,
      settings: this.settings,
    };

    const decision: ReminderDecision = {
      shouldSend: true,
      messageType,
      reason: 'Manual trigger',
    };

    const result = await this.sendMessage(context, decision);

    if (result.success) {
      await this.updateTracking(task.id, decision.messageType);
      log.info({ messageType }, 'Manual reminder sent');
    }

    return result;
  }

  /**
   * Send the actual message
   */
  private async sendMessage(
    context: ReminderContext,
    decision: ReminderDecision
  ): Promise<SendResult> {
    const { task, client, reminderCount } = context;
    
    // Get firm name
    const firm = await prisma.firm.findUnique({
      where: { id: this.firmId },
      select: { name: true },
    });
    const firmName = firm?.name || 'CAFlow';

    let messageContent;
    let recipient: string;

    if (decision.messageType === 'ESCALATION') {
      // Send to firm owner
      const firmWithOwner = await prisma.firm.findUnique({
        where: { id: this.firmId },
        include: { owner: { select: { email: true, name: true } } },
      });
      
      if (!firmWithOwner?.owner.email) {
        return { success: false, error: 'No owner email found' };
      }

      recipient = firmWithOwner.owner.email;
      const daysOverdue = task.dueDate 
        ? Math.ceil((new Date().getTime() - new Date(task.dueDate).getTime()) / (1000 * 60 * 60 * 24))
        : 0;
      
      messageContent = buildEscalationMessage(
        task,
        client,
        firmName,
        firmWithOwner.owner.name || 'CA',
        daysOverdue,
        reminderCount
      );
    } else {
      // Send to client
      recipient = client.email;
      messageContent = buildReminderMessage(task, client, firmName);
    }

    // Send email
    const emailResult = await sendEmail({
      to: recipient,
      subject: messageContent.subject,
      html: messageContent.body,
      text: messageContent.textBody,
    });

    // Log the communication
    await this.logCommunication(
      client.id,
      task.id,
      decision.messageType,
      recipient,
      messageContent.subject,
      emailResult.success ? 'SENT' : 'FAILED',
      emailResult.error
    );

    return emailResult;
  }

  /**
   * Get reminder tracker data
   */
  private async getReminderTracker(taskId: string): Promise<{
    reminderCount: number;
    lastReminderAt: Date | null;
    escalationSentAt: Date | null;
  } | null> {
    try {
      const prismaAny = prisma as any;
      if (!prismaAny.reminderTracker) return null;
      
      return await prismaAny.reminderTracker.findUnique({
        where: { complianceTaskId: taskId },
      });
    } catch {
      return null;
    }
  }

  /**
   * Update reminder tracking after sending
   */
  private async updateTracking(taskId: string, messageType: MessageType): Promise<void> {
    const now = new Date();

    try {
      const prismaAny = prisma as any;
      if (prismaAny.reminderTracker) {
        await prismaAny.reminderTracker.upsert({
          where: { complianceTaskId: taskId },
          create: {
            complianceTaskId: taskId,
            reminderCount: messageType === 'REMINDER' ? 1 : 0,
            lastReminderAt: messageType === 'REMINDER' ? now : null,
            escalationSentAt: messageType === 'ESCALATION' ? now : null,
          },
          update: {
            reminderCount: messageType === 'REMINDER' ? { increment: 1 } : undefined,
            lastReminderAt: messageType === 'REMINDER' ? now : undefined,
            escalationSentAt: messageType === 'ESCALATION' ? now : undefined,
          },
        });
      }
    } catch {
      // Model not available yet
    }

    // Update the task
    await prisma.complianceTask.update({
      where: { id: taskId },
      data: {
        reminderSent: true,
        reminderSentAt: now,
      },
    });
  }

  /**
   * Log the communication
   */
  private async logCommunication(
    clientId: string,
    taskId: string,
    messageType: MessageType,
    recipient: string,
    subject: string,
    status: 'SENT' | 'FAILED',
    errorMessage?: string
  ): Promise<void> {
    try {
      const prismaAny = prisma as any;
      if (!prismaAny.communicationLog) return;
      
      await prismaAny.communicationLog.create({
        data: {
          firmId: this.firmId,
          clientId,
          taskId,
          type: messageType,
          channel: 'EMAIL',
          status,
          recipient,
          subject,
          sentAt: new Date(),
          failureReason: errorMessage,
        },
      });
    } catch {
      // Model not available yet
    }
  }

  /**
   * Get count of messages sent today
   */
  private async getSentTodayCount(): Promise<number> {
    try {
      const prismaAny = prisma as any;
      if (!prismaAny.communicationLog) return 0;
      
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      return await prismaAny.communicationLog.count({
        where: {
          firmId: this.firmId,
          sentAt: { gte: startOfDay },
          status: 'SENT',
        },
      });
    } catch {
      return 0;
    }
  }

  /**
   * Get count of messages sent to client in last 7 days
   */
  private async getClientMessagesLast7Days(clientId: string): Promise<number> {
    try {
      const prismaAny = prisma as any;
      if (!prismaAny.communicationLog) return 0;
      
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      return await prismaAny.communicationLog.count({
        where: {
          clientId,
          sentAt: { gte: sevenDaysAgo },
          status: 'SENT',
        },
      });
    } catch {
      return 0;
    }
  }
}

// ===========================================
// Factory Function
// ===========================================

export function createReminderEngine(
  firmId: string,
  correlationId?: string
): ReminderEngine {
  return new ReminderEngine(firmId, correlationId);
}
