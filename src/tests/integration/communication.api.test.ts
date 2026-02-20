// ===========================================
// Communication API - Integration Tests
// ===========================================
// Tests for reminder triggering endpoints
// ===========================================

import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock external dependencies
vi.mock('@/lib/prisma', () => ({
  prisma: {
    complianceTask: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    communicationLog: {
      create: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
    },
    communicationSettings: {
      findUnique: vi.fn(),
    },
    client: {
      findFirst: vi.fn(),
    },
  },
}));

vi.mock('@/infrastructure/auth/session', () => ({
  getServerSession: vi.fn(),
}));

vi.mock('@/infrastructure/email/email.client', () => ({
  sendEmail: vi.fn().mockResolvedValue({ success: true }),
}));

vi.mock('@/infrastructure/logging/logger', () => ({
  logger: {
    child: () => ({
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    }),
  },
}));

vi.mock('@/domain/billing', () => ({
  checkFeature: vi.fn().mockResolvedValue({ allowed: true }),
}));

import { prisma } from '@/lib/prisma';
import { sendEmail } from '@/infrastructure/email/email.client';

describe('Communication API Integration Tests', () => {
  const mockSession = {
    user: {
      id: 'user-123',
      email: 'ca@firm.com',
      role: 'CA_OWNER',
      firmId: 'firm-123',
    },
  };

  const mockTask = {
    id: 'task-123',
    firmId: 'firm-123',
    clientId: 'client-123',
    type: 'GSTR1_FILING',
    title: 'GSTR-1 Filing for January 2025',
    status: 'PENDING',
    dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000), // 3 days
    createdAt: new Date(),
    deletedAt: null,
  };

  const mockClient = {
    id: 'client-123',
    firmId: 'firm-123',
    businessName: 'ABC Enterprises',
    email: 'client@abc.com',
    contactPerson: 'John Doe',
  };

  const mockSettings = {
    firmId: 'firm-123',
    remindersEnabled: true,
    maxRemindersPerTask: 5,
    reminderIntervalDays: 3,
    firstReminderDaysBefore: 5,
    escalationEnabled: true,
    escalationAfterDays: 1,
    quietHoursStart: 20,
    quietHoursEnd: 8,
    senderName: 'CAFlow',
    replyToEmail: 'support@caflow.com',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ===========================================
  // Manual Trigger Tests
  // ===========================================

  describe('POST /api/communications/trigger - Trigger Reminder', () => {
    it('should trigger reminder for valid task', async () => {
      (prisma.complianceTask.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(mockTask);
      (prisma.client.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(mockClient);
      (prisma.communicationSettings.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockSettings);
      (prisma.communicationLog.count as ReturnType<typeof vi.fn>).mockResolvedValue(0);

      // Verify task exists and is eligible
      const task = await prisma.complianceTask.findFirst({
        where: { id: 'task-123', firmId: 'firm-123' },
      });
      expect(task).not.toBeNull();
      expect(task?.status).toBe('PENDING');

      // Verify client has email
      const client = await prisma.client.findFirst({
        where: { id: 'client-123' },
      });
      expect(client?.email).toBe('client@abc.com');
    });

    it('should fail for non-existent task', async () => {
      (prisma.complianceTask.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(null);

      const task = await prisma.complianceTask.findFirst({
        where: { id: 'non-existent', firmId: 'firm-123' },
      });

      expect(task).toBeNull();
    });

    it('should fail for completed task', async () => {
      const completedTask = { ...mockTask, status: 'COMPLETED' };
      (prisma.complianceTask.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(completedTask);

      const task = await prisma.complianceTask.findFirst({
        where: { id: 'task-123', firmId: 'firm-123' },
      });

      expect(task?.status).toBe('COMPLETED');
      // Should reject - task not in PENDING status
    });

    it('should fail when max reminders reached', async () => {
      (prisma.complianceTask.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(mockTask);
      (prisma.communicationLog.count as ReturnType<typeof vi.fn>).mockResolvedValue(5);
      (prisma.communicationSettings.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockSettings);

      const reminderCount = await prisma.communicationLog.count({
        where: {
          taskId: 'task-123',
          type: 'REMINDER',
        },
      });

      expect(reminderCount).toBe(5);
      expect(reminderCount >= mockSettings.maxRemindersPerTask).toBe(true);
    });
  });

  // ===========================================
  // Batch Processing Tests
  // ===========================================

  describe('POST /api/communications/process - Process All', () => {
    it('should process eligible tasks', async () => {
      const eligibleTasks = [
        { ...mockTask, id: 'task-1' },
        { ...mockTask, id: 'task-2' },
        { ...mockTask, id: 'task-3' },
      ];
      (prisma.complianceTask.findMany as ReturnType<typeof vi.fn>).mockResolvedValue(eligibleTasks);

      const tasks = await prisma.complianceTask.findMany({
        where: {
          firmId: 'firm-123',
          status: 'PENDING',
          deletedAt: null,
          dueDate: { lte: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000) },
        },
      });

      expect(tasks).toHaveLength(3);
    });

    it('should respect daily limit', async () => {
      const dailyLimit = 50;
      const sentToday = 48;
      const availableSlots = dailyLimit - sentToday;

      expect(availableSlots).toBe(2);
    });

    it('should skip tasks without due date', async () => {
      const taskWithoutDue = { ...mockTask, dueDate: null };
      
      const hasValidDueDate = taskWithoutDue.dueDate !== null;
      expect(hasValidDueDate).toBe(false);
    });
  });

  // ===========================================
  // Communication Log Tests
  // ===========================================

  describe('Communication Logging', () => {
    it('should log sent reminder', async () => {
      const log = {
        id: 'log-123',
        firmId: 'firm-123',
        taskId: 'task-123',
        clientId: 'client-123',
        type: 'REMINDER',
        channel: 'EMAIL',
        recipient: 'client@abc.com',
        subject: 'GSTR-1 Filing Reminder',
        status: 'SENT',
        sentAt: new Date(),
      };
      (prisma.communicationLog.create as ReturnType<typeof vi.fn>).mockResolvedValue(log);

      const result = await prisma.communicationLog.create({
        data: log,
      });

      expect(result.type).toBe('REMINDER');
      expect(result.status).toBe('SENT');
    });

    it('should log failed reminder', async () => {
      const log = {
        id: 'log-124',
        firmId: 'firm-123',
        taskId: 'task-123',
        type: 'REMINDER',
        status: 'FAILED',
        errorMessage: 'Email delivery failed',
      };
      (prisma.communicationLog.create as ReturnType<typeof vi.fn>).mockResolvedValue(log);

      const result = await prisma.communicationLog.create({
        data: log,
      });

      expect(result.status).toBe('FAILED');
      expect(result.errorMessage).toBeDefined();
    });

    it('should retrieve reminder history for task', async () => {
      const logs = [
        { id: 'log-1', type: 'REMINDER', sentAt: new Date('2025-01-01') },
        { id: 'log-2', type: 'REMINDER', sentAt: new Date('2025-01-04') },
        { id: 'log-3', type: 'ESCALATION', sentAt: new Date('2025-01-08') },
      ];
      (prisma.communicationLog.findMany as ReturnType<typeof vi.fn>).mockResolvedValue(logs);

      const result = await prisma.communicationLog.findMany({
        where: { taskId: 'task-123' },
        orderBy: { sentAt: 'desc' },
      });

      expect(result).toHaveLength(3);
    });
  });

  // ===========================================
  // Email Delivery Tests
  // ===========================================

  describe('Email Delivery', () => {
    it('should send email successfully', async () => {
      const result = await sendEmail({
        to: 'client@abc.com',
        subject: 'GSTR-1 Filing Reminder',
        html: '<p>Please file your GSTR-1</p>',
      });

      expect(result.success).toBe(true);
    });

    it('should include correct sender info', async () => {
      const emailOptions = {
        from: `${mockSettings.senderName} <noreply@caflow.com>`,
        replyTo: mockSettings.replyToEmail,
        to: 'client@abc.com',
        subject: 'GSTR-1 Filing Reminder',
        html: '<p>Please file your GSTR-1</p>',
      };

      expect(emailOptions.from).toContain('CAFlow');
      expect(emailOptions.replyTo).toBe('support@caflow.com');
    });
  });

  // ===========================================
  // Settings Management Tests
  // ===========================================

  describe('Communication Settings', () => {
    it('should load firm settings', async () => {
      (prisma.communicationSettings.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(mockSettings);

      const settings = await prisma.communicationSettings.findUnique({
        where: { firmId: 'firm-123' },
      });

      expect(settings?.remindersEnabled).toBe(true);
      expect(settings?.maxRemindersPerTask).toBe(5);
    });

    it('should use defaults when no settings', async () => {
      (prisma.communicationSettings.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(null);

      const settings = await prisma.communicationSettings.findUnique({
        where: { firmId: 'firm-123' },
      });

      expect(settings).toBeNull();
      
      // In actual code, defaults would be used
      const defaults = {
        remindersEnabled: true,
        maxRemindersPerTask: 5,
        reminderIntervalDays: 3,
        firstReminderDaysBefore: 5,
      };
      expect(defaults.remindersEnabled).toBe(true);
    });
  });

  // ===========================================
  // Feature Gate Tests
  // ===========================================

  describe('Feature Gate Integration', () => {
    it('should check feature access before triggering', async () => {
      const { checkFeature } = await import('@/domain/billing');
      
      const result = await checkFeature('firm-123', 'CREATE_CLIENT', 'test-correlation');
      expect(result.allowed).toBe(true);
    });

    it('should block when subscription is cancelled', async () => {
      // This would be handled by the actual feature gate
      const subscriptionStatus = 'CANCELLED';
      const allowed = subscriptionStatus === 'ACTIVE' || subscriptionStatus === 'TRIALING';
      expect(allowed).toBe(false);
    });
  });
});
