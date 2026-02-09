// ===========================================
// Compliance Module - Task Lifecycle Service
// ===========================================
// Manages task status transitions and lifecycle
// ===========================================

import { prisma } from '@/lib/prisma';
import { logger } from '@/infrastructure/logging/logger';
import type { 
  ComplianceTask,
  ComplianceTaskWithClient,
  ListTasksQuery,
  ListTasksResult,
  TaskStatus,
} from './compliance.types';
import { 
  TaskNotFoundError, 
  InvalidTaskStatusTransitionError 
} from './compliance.types';
import { isPastDue, isDueSoon } from './due-date.engine';

// ===========================================
// List Tasks
// ===========================================

/**
 * List compliance tasks with filters and pagination
 */
export async function listTasks(
  firmId: string,
  query: ListTasksQuery,
  assignedToUserId: string | null, // For staff filtering
  correlationId: string
): Promise<ListTasksResult> {
  const log = logger.child({
    module: 'compliance',
    action: 'LIST_TASKS',
    firmId,
    correlationId,
  });

  log.debug({ query }, 'Listing tasks');

  const { clientId, status, taskType, fromDate, toDate, page, limit } = query;
  const skip = (page - 1) * limit;

  // Build where clause
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const where: any = {
    firmId,
    deletedAt: null,
  };

  if (clientId) {
    where.clientId = clientId;
  }

  if (status) {
    where.status = status;
  }

  if (taskType) {
    where.taskType = taskType;
  }

  if (fromDate) {
    where.dueDate = { ...where.dueDate, gte: new Date(fromDate) };
  }

  if (toDate) {
    where.dueDate = { ...where.dueDate, lte: new Date(toDate) };
  }

  // For staff, filter by assigned clients
  if (assignedToUserId) {
    where.client = {
      assignments: {
        some: {
          deletedAt: null,
          firmMember: {
            userId: assignedToUserId,
            deletedAt: null,
          },
        },
      },
    };
  }

  // Get tasks with client info
  const [tasks, total] = await Promise.all([
    prisma.complianceTask.findMany({
      where,
      include: {
        client: {
          select: {
            id: true,
            businessName: true,
            gstin: true,
          },
        },
      },
      orderBy: [
        { status: 'asc' }, // PENDING/OVERDUE first
        { dueDate: 'asc' },
      ],
      skip,
      take: limit,
    }),
    prisma.complianceTask.count({ where }),
  ]);

  // Get summary counts
  const [pending, overdue, completed] = await Promise.all([
    prisma.complianceTask.count({
      where: { ...where, status: 'PENDING' },
    }),
    prisma.complianceTask.count({
      where: { ...where, status: 'OVERDUE' },
    }),
    prisma.complianceTask.count({
      where: { ...where, status: 'COMPLETED' },
    }),
  ]);

  // Count due soon (pending tasks due within 7 days)
  const now = new Date();
  const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const dueSoon = await prisma.complianceTask.count({
    where: {
      ...where,
      status: 'PENDING',
      dueDate: {
        gte: now,
        lte: sevenDaysFromNow,
      },
    },
  });

  log.debug({ total, pending, overdue, completed, dueSoon }, 'Tasks retrieved');

  return {
    tasks: tasks.map(mapPrismaTaskToTask),
    total,
    page,
    limit,
    hasMore: skip + tasks.length < total,
    summary: {
      pending,
      overdue,
      completed,
      dueSoon,
    },
  };
}

// ===========================================
// Get Task by ID
// ===========================================

export async function getTaskById(
  firmId: string,
  taskId: string,
  correlationId: string
): Promise<ComplianceTaskWithClient> {
  const log = logger.child({
    module: 'compliance',
    action: 'GET_TASK',
    firmId,
    taskId,
    correlationId,
  });

  log.debug('Fetching task');

  const task = await prisma.complianceTask.findFirst({
    where: {
      id: taskId,
      firmId,
      deletedAt: null,
    },
    include: {
      client: {
        select: {
          id: true,
          businessName: true,
          gstin: true,
        },
      },
    },
  });

  if (!task) {
    throw new TaskNotFoundError(taskId);
  }

  return mapPrismaTaskToTask(task);
}

// ===========================================
// Complete Task
// ===========================================

export async function completeTask(
  firmId: string,
  taskId: string,
  userId: string,
  notes: string | undefined,
  correlationId: string
): Promise<ComplianceTask> {
  const log = logger.child({
    module: 'compliance',
    action: 'COMPLETE_TASK',
    firmId,
    taskId,
    userId,
    correlationId,
  });

  log.info('Completing task');

  // Get existing task
  const task = await prisma.complianceTask.findFirst({
    where: {
      id: taskId,
      firmId,
      deletedAt: null,
    },
  });

  if (!task) {
    throw new TaskNotFoundError(taskId);
  }

  // Validate status transition
  if (task.status === 'COMPLETED') {
    log.warn('Task already completed');
    return mapPrismaTaskToTaskSimple(task);
  }

  if (task.status === 'CANCELLED') {
    throw new InvalidTaskStatusTransitionError('CANCELLED', 'COMPLETED');
  }

  // Update task
  const updated = await prisma.complianceTask.update({
    where: { id: taskId },
    data: {
      status: 'COMPLETED',
      completedAt: new Date(),
      completedById: userId,
      notes: notes || task.notes,
    },
  });

  log.info('Task completed successfully');

  return mapPrismaTaskToTaskSimple(updated);
}

// ===========================================
// Override Task (Cancel/Mark N/A)
// ===========================================

export async function overrideTask(
  firmId: string,
  taskId: string,
  userId: string,
  reason: string,
  newStatus: 'CANCELLED',
  correlationId: string
): Promise<ComplianceTask> {
  const log = logger.child({
    module: 'compliance',
    action: 'OVERRIDE_TASK',
    firmId,
    taskId,
    userId,
    correlationId,
  });

  log.info({ reason, newStatus }, 'Overriding task');

  // Get existing task
  const task = await prisma.complianceTask.findFirst({
    where: {
      id: taskId,
      firmId,
      deletedAt: null,
    },
  });

  if (!task) {
    throw new TaskNotFoundError(taskId);
  }

  // Can't override completed tasks
  if (task.status === 'COMPLETED') {
    throw new InvalidTaskStatusTransitionError('COMPLETED', newStatus);
  }

  // Update task with override info
  const updated = await prisma.complianceTask.update({
    where: { id: taskId },
    data: {
      status: newStatus,
      overrideReason: reason,
      overriddenAt: new Date(),
      overriddenById: userId,
    },
  });

  log.info('Task overridden successfully');

  return mapPrismaTaskToTaskSimple(updated);
}

// ===========================================
// Mark Overdue Tasks
// ===========================================

/**
 * Find and mark all overdue tasks
 * This should be run daily via cron
 */
export async function markOverdueTasks(
  correlationId: string
): Promise<{ updated: number }> {
  const log = logger.child({
    module: 'compliance',
    action: 'MARK_OVERDUE',
    correlationId,
  });

  log.info('Checking for overdue tasks');

  const now = new Date();

  // Find pending tasks past due date
  const result = await prisma.complianceTask.updateMany({
    where: {
      status: 'PENDING',
      dueDate: { lt: now },
      deletedAt: null,
    },
    data: {
      status: 'OVERDUE',
    },
  });

  log.info({ updated: result.count }, 'Overdue tasks marked');

  return { updated: result.count };
}

// ===========================================
// Mark In Progress
// ===========================================

export async function markTaskInProgress(
  firmId: string,
  taskId: string,
  correlationId: string
): Promise<ComplianceTask> {
  const log = logger.child({
    module: 'compliance',
    action: 'MARK_IN_PROGRESS',
    firmId,
    taskId,
    correlationId,
  });

  log.info('Marking task in progress');

  const task = await prisma.complianceTask.findFirst({
    where: {
      id: taskId,
      firmId,
      deletedAt: null,
    },
  });

  if (!task) {
    throw new TaskNotFoundError(taskId);
  }

  if (!['PENDING', 'OVERDUE'].includes(task.status)) {
    throw new InvalidTaskStatusTransitionError(task.status, 'IN_PROGRESS');
  }

  const updated = await prisma.complianceTask.update({
    where: { id: taskId },
    data: { status: 'IN_PROGRESS' },
  });

  log.info('Task marked in progress');

  return mapPrismaTaskToTaskSimple(updated);
}

// ===========================================
// Helper Functions
// ===========================================

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapPrismaTaskToTask(task: any): ComplianceTaskWithClient {
  return {
    id: task.id,
    firmId: task.firmId,
    clientId: task.clientId,
    title: task.title,
    description: task.description,
    taskType: task.taskType,
    period: task.period,
    dueDate: task.dueDate,
    completedAt: task.completedAt,
    completedById: task.completedById,
    status: task.status,
    priority: task.priority,
    assignedToId: task.assignedToId,
    notes: task.notes,
    overrideReason: task.overrideReason,
    overriddenAt: task.overriddenAt,
    overriddenById: task.overriddenById,
    isAutoGenerated: task.isAutoGenerated,
    createdAt: task.createdAt,
    deletedAt: task.deletedAt,
    client: task.client,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapPrismaTaskToTaskSimple(task: any): ComplianceTask {
  return {
    id: task.id,
    firmId: task.firmId,
    clientId: task.clientId,
    title: task.title,
    description: task.description,
    taskType: task.taskType,
    period: task.period,
    dueDate: task.dueDate,
    completedAt: task.completedAt,
    completedById: task.completedById,
    status: task.status,
    priority: task.priority,
    assignedToId: task.assignedToId,
    notes: task.notes,
    overrideReason: task.overrideReason,
    overriddenAt: task.overriddenAt,
    overriddenById: task.overriddenById,
    isAutoGenerated: task.isAutoGenerated,
    createdAt: task.createdAt,
    deletedAt: task.deletedAt,
  };
}
