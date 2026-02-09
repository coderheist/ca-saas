// ===========================================
// Compliance Calendar Engine Service
// ===========================================
// Auto-generates compliance tasks based on client
// configuration and tracks due dates
// ===========================================

import { prisma } from '@/lib/prisma';
import {
  ComplianceTaskType,
  TaskStatus,
  TaskPriority,
  FilingFrequency,
  GSTType,
} from '@prisma/client';
import { addMonths, addDays, startOfMonth, endOfMonth, setDate, isBefore, isAfter, differenceInDays } from 'date-fns';

// ===========================================
// Task Configuration
// ===========================================

interface TaskTemplate {
  type: ComplianceTaskType;
  title: string;
  description: string;
  dueDayOfMonth: number;
  applicableGstTypes?: GSTType[];
  applicableFilingFrequency?: FilingFrequency[];
  priority: TaskPriority;
}

// GST compliance task templates
const GST_TASK_TEMPLATES: TaskTemplate[] = [
  {
    type: ComplianceTaskType.GSTR1_FILING,
    title: 'GSTR-1 Filing',
    description: 'File GSTR-1 (Outward supplies) for the period',
    dueDayOfMonth: 11,
    applicableGstTypes: [GSTType.REGULAR],
    applicableFilingFrequency: [FilingFrequency.MONTHLY],
    priority: TaskPriority.HIGH,
  },
  {
    type: ComplianceTaskType.GSTR1_FILING,
    title: 'GSTR-1 Quarterly Filing',
    description: 'File GSTR-1 (Outward supplies) for the quarter',
    dueDayOfMonth: 13,
    applicableGstTypes: [GSTType.REGULAR],
    applicableFilingFrequency: [FilingFrequency.QUARTERLY],
    priority: TaskPriority.HIGH,
  },
  {
    type: ComplianceTaskType.GSTR3B_FILING,
    title: 'GSTR-3B Filing',
    description: 'File GSTR-3B (Summary return) and pay taxes',
    dueDayOfMonth: 20,
    applicableGstTypes: [GSTType.REGULAR],
    applicableFilingFrequency: [FilingFrequency.MONTHLY],
    priority: TaskPriority.URGENT,
  },
  {
    type: ComplianceTaskType.GSTR3B_FILING,
    title: 'GSTR-3B Quarterly Filing',
    description: 'File GSTR-3B (Summary return) for the quarter',
    dueDayOfMonth: 22,
    applicableGstTypes: [GSTType.REGULAR],
    applicableFilingFrequency: [FilingFrequency.QUARTERLY],
    priority: TaskPriority.URGENT,
  },
  {
    type: ComplianceTaskType.GST_RECONCILIATION,
    title: 'GST Reconciliation',
    description: 'Reconcile purchase data with GSTR-2B',
    dueDayOfMonth: 15,
    applicableGstTypes: [GSTType.REGULAR],
    priority: TaskPriority.MEDIUM,
  },
];

// Annual compliance templates
const ANNUAL_TASK_TEMPLATES: TaskTemplate[] = [
  {
    type: ComplianceTaskType.GSTR9_FILING,
    title: 'GSTR-9 Annual Return',
    description: 'File annual GST return (GSTR-9)',
    dueDayOfMonth: 31, // December 31st
    applicableGstTypes: [GSTType.REGULAR],
    priority: TaskPriority.HIGH,
  },
  {
    type: ComplianceTaskType.ITR_FILING,
    title: 'Income Tax Return Filing',
    description: 'File annual income tax return',
    dueDayOfMonth: 31, // July 31st for non-audit, September 30th for audit
    priority: TaskPriority.HIGH,
  },
];

// ===========================================
// Auto-Generation Engine
// ===========================================

export async function generateMonthlyTasks(
  firmId: string,
  month: Date
): Promise<{ created: number; skipped: number }> {
  const clients = await prisma.client.findMany({
    where: {
      firmId,
      status: 'ACTIVE',
      gstRegistered: true,
    },
    select: {
      id: true,
      businessName: true,
      gstType: true,
      filingFrequency: true,
    },
  });

  let created = 0;
  let skipped = 0;

  for (const client of clients) {
    const tasks = await generateClientTasks(firmId, client, month);
    created += tasks.created;
    skipped += tasks.skipped;
  }

  return { created, skipped };
}

async function generateClientTasks(
  firmId: string,
  client: {
    id: string;
    businessName: string;
    gstType: GSTType | null;
    filingFrequency: FilingFrequency | null;
  },
  month: Date
): Promise<{ created: number; skipped: number }> {
  let created = 0;
  let skipped = 0;

  for (const template of GST_TASK_TEMPLATES) {
    // Check if task is applicable to this client
    if (!isTaskApplicable(template, client.gstType, client.filingFrequency)) {
      continue;
    }

    // Calculate due date
    const dueDate = calculateDueDate(month, template.dueDayOfMonth);

    // Check if task already exists
    const existingTask = await prisma.complianceTask.findFirst({
      where: {
        firmId,
        clientId: client.id,
        taskType: template.type,
        dueDate: {
          gte: startOfMonth(dueDate),
          lte: endOfMonth(dueDate),
        },
      },
    });

    if (existingTask) {
      skipped++;
      continue;
    }

    // Create the task
    const periodStr = formatPeriod(month, client.filingFrequency);

    await prisma.complianceTask.create({
      data: {
        firmId,
        clientId: client.id,
        title: `${template.title} - ${client.businessName}`,
        description: `${template.description}. Period: ${periodStr}`,
        taskType: template.type,
        dueDate,
        status: TaskStatus.PENDING,
        priority: template.priority,
        isAutoGenerated: true,
      },
    });

    created++;
  }

  return { created, skipped };
}

function isTaskApplicable(
  template: TaskTemplate,
  clientGstType: GSTType | null,
  clientFilingFrequency: FilingFrequency | null
): boolean {
  // Check GST type
  if (template.applicableGstTypes && clientGstType) {
    if (!template.applicableGstTypes.includes(clientGstType)) {
      return false;
    }
  }

  // Check filing frequency
  if (template.applicableFilingFrequency && clientFilingFrequency) {
    if (!template.applicableFilingFrequency.includes(clientFilingFrequency)) {
      return false;
    }
  }

  return true;
}

function calculateDueDate(month: Date, dayOfMonth: number): Date {
  // For tasks due next month (like GSTR-1 for Jan is due Feb 11)
  const nextMonth = addMonths(month, 1);
  const lastDayOfMonth = endOfMonth(nextMonth).getDate();
  const actualDay = Math.min(dayOfMonth, lastDayOfMonth);
  return setDate(nextMonth, actualDay);
}

function formatPeriod(month: Date, frequency: FilingFrequency | null): string {
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  if (frequency === FilingFrequency.QUARTERLY) {
    const quarter = Math.floor(month.getMonth() / 3) + 1;
    return `Q${quarter} ${month.getFullYear()}`;
  }

  return `${monthNames[month.getMonth()]} ${month.getFullYear()}`;
}

// ===========================================
// Task Queries
// ===========================================

export async function getUpcomingTasks(
  firmId: string,
  days: number = 7
) {
  const today = new Date();
  const futureDate = addDays(today, days);

  return prisma.complianceTask.findMany({
    where: {
      firmId,
      status: { in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS] },
      dueDate: {
        gte: today,
        lte: futureDate,
      },
    },
    include: {
      client: {
        select: {
          id: true,
          businessName: true,
        },
      },
    },
    orderBy: {
      dueDate: 'asc',
    },
  });
}

export async function getOverdueTasks(
  firmId: string
) {
  const today = new Date();

  return prisma.complianceTask.findMany({
    where: {
      firmId,
      status: { in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS] },
      dueDate: {
        lt: today,
      },
    },
    include: {
      client: {
        select: {
          id: true,
          businessName: true,
        },
      },
    },
    orderBy: {
      dueDate: 'asc',
    },
  });
}

export async function getTasksByClient(
  firmId: string,
  clientId: string,
  status?: TaskStatus[]
): Promise<ComplianceTaskWithClient[]> {
  return prisma.complianceTask.findMany({
    where: {
      firmId,
      clientId,
      ...(status && { status: { in: status } }),
    },
    include: {
      client: {
        select: {
          id: true,
          businessName: true,
        },
      },
    },
    orderBy: {
      dueDate: 'asc',
    },
  });
}

export async function updateTaskStatus(
  firmId: string,
  taskId: string,
  status: TaskStatus,
  notes?: string
): Promise<void> {
  await prisma.complianceTask.update({
    where: {
      id: taskId,
      firmId, // Ensure firm-level isolation
    },
    data: {
      status,
      notes: notes || undefined,
      completedAt: status === TaskStatus.COMPLETED ? new Date() : null,
    },
  });
}

// ===========================================
// Dashboard Statistics
// ===========================================

export interface ComplianceStats {
  total: number;
  pending: number;
  inProgress: number;
  completed: number;
  overdue: number;
  dueSoon: number; // Due within 3 days
  completionRate: number;
}

export async function getComplianceStats(
  firmId: string,
  startDate?: Date,
  endDate?: Date
): Promise<ComplianceStats> {
  const today = new Date();
  const threeDaysFromNow = addDays(today, 3);

  const whereClause = {
    firmId,
    ...(startDate && endDate && {
      dueDate: {
        gte: startDate,
        lte: endDate,
      },
    }),
  };

  const [total, pending, inProgress, completed, overdue, dueSoon] = await Promise.all([
    prisma.complianceTask.count({ where: whereClause }),
    prisma.complianceTask.count({ where: { ...whereClause, status: TaskStatus.PENDING } }),
    prisma.complianceTask.count({ where: { ...whereClause, status: TaskStatus.IN_PROGRESS } }),
    prisma.complianceTask.count({ where: { ...whereClause, status: TaskStatus.COMPLETED } }),
    prisma.complianceTask.count({
      where: {
        ...whereClause,
        status: { in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS] },
        dueDate: { lt: today },
      },
    }),
    prisma.complianceTask.count({
      where: {
        ...whereClause,
        status: { in: [TaskStatus.PENDING, TaskStatus.IN_PROGRESS] },
        dueDate: {
          gte: today,
          lte: threeDaysFromNow,
        },
      },
    }),
  ]);

  const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

  return {
    total,
    pending,
    inProgress,
    completed,
    overdue,
    dueSoon,
    completionRate,
  };
}

// Type for tasks with client info
type ComplianceTaskWithClient = Awaited<ReturnType<typeof getUpcomingTasks>>[number];

export type { ComplianceTaskWithClient };
