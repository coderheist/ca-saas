// ===========================================
// Dashboard Repository
// ===========================================
// Aggregated read queries for dashboard
// Optimized for fast retrieval, no writes
// ===========================================

import prisma from '@/lib/prisma';
import { logger } from '@/infrastructure/logging/logger';
import type {
  RawComplianceTask,
  RawNotice,
  RawGSTReturn,
  RawReconciliation,
  AggregatedRiskData,
} from '@/domain/dashboard/risk.engine';
import type { StaffWorkload } from '@/domain/dashboard/dashboard.types';

// ===========================================
// Filter Types
// ===========================================

export interface ClientFilter {
  assignedToId?: string;
}

// ===========================================
// Dashboard Repository
// ===========================================

export class DashboardRepository {
  // ===========================================
  // Count Methods (for Summary)
  // ===========================================
  
  /**
   * Count overdue compliance tasks
   */
  async countOverdueTasks(
    firmId: string,
    clientFilter?: ClientFilter
  ): Promise<number> {
    const now = new Date();
    
    return prisma.complianceTask.count({
      where: {
        firmId,
        deletedAt: null,
        status: { in: ['PENDING', 'IN_PROGRESS'] },
        dueDate: { lt: now },
        ...(clientFilter?.assignedToId && {
          assignedToId: clientFilter.assignedToId,
        }),
      },
    });
  }
  
  /**
   * Count high-risk items (overdue tasks + critical notices)
   */
  async countHighRiskItems(
    firmId: string,
    clientFilter?: ClientFilter
  ): Promise<number> {
    const now = new Date();
    const threeDaysFromNow = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
    
    const [overdueTasks, criticalNotices] = await Promise.all([
      prisma.complianceTask.count({
        where: {
          firmId,
          deletedAt: null,
          status: { in: ['PENDING', 'IN_PROGRESS', 'OVERDUE'] },
          dueDate: { lt: now },
          ...(clientFilter?.assignedToId && {
            assignedToId: clientFilter.assignedToId,
          }),
        },
      }),
      prisma.notice.count({
        where: {
          firmId,
          deletedAt: null,
          status: { notIn: ['CLOSED', 'RESPONSE_SUBMITTED'] },
          dueDate: { lte: threeDaysFromNow },
          ...(clientFilter?.assignedToId && {
            client: { assignments: { some: { firmMemberId: clientFilter.assignedToId } } },
          }),
        },
      }),
    ]);
    
    return overdueTasks + criticalNotices;
  }
  
  /**
   * Count pending notices requiring action
   */
  async countPendingNotices(
    firmId: string,
    clientFilter?: ClientFilter
  ): Promise<number> {
    return prisma.notice.count({
      where: {
        firmId,
        deletedAt: null,
        status: { in: ['RECEIVED', 'UNDER_REVIEW', 'ACTION_REQUIRED'] },
        ...(clientFilter?.assignedToId && {
          client: { assignments: { some: { firmMemberId: clientFilter.assignedToId } } },
        }),
      },
    });
  }
  
  /**
   * Count tasks with deadlines in the next N days
   */
  async countUpcomingDeadlines(
    firmId: string,
    daysAhead: number,
    clientFilter?: ClientFilter
  ): Promise<number> {
    const now = new Date();
    const futureDate = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000);
    
    return prisma.complianceTask.count({
      where: {
        firmId,
        deletedAt: null,
        status: { in: ['PENDING', 'IN_PROGRESS'] },
        dueDate: { gte: now, lte: futureDate },
        ...(clientFilter?.assignedToId && {
          assignedToId: clientFilter.assignedToId,
        }),
      },
    });
  }
  
  /**
   * Count pending (unfiled) GST returns
   */
  async countPendingGSTReturns(
    firmId: string,
    clientFilter?: ClientFilter
  ): Promise<number> {
    return prisma.gSTReturn.count({
      where: {
        firmId,
        deletedAt: null,
        status: { in: ['DRAFT', 'PREPARED'] },
        ...(clientFilter?.assignedToId && {
          client: { assignments: { some: { firmMemberId: clientFilter.assignedToId } } },
        }),
      },
    });
  }
  
  /**
   * Count unfiled returns due in the next N days
   */
  async countUnfiledReturnsNearDue(
    firmId: string,
    daysAhead: number,
    clientFilter?: ClientFilter
  ): Promise<number> {
    const now = new Date();
    const futureDate = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000);
    
    return prisma.gSTReturn.count({
      where: {
        firmId,
        deletedAt: null,
        status: { in: ['DRAFT', 'PREPARED'] },
        dueDate: { gte: now, lte: futureDate },
        ...(clientFilter?.assignedToId && {
          client: { assignments: { some: { firmMemberId: clientFilter.assignedToId } } },
        }),
      },
    });
  }
  
  /**
   * Count reconciliation runs with unresolved gaps
   */
  async countReconciliationGaps(
    firmId: string,
    clientFilter?: ClientFilter
  ): Promise<number> {
    // This counts unique reconciliation runs with issues
    const runs = await prisma.gSTReconciliationRun.findMany({
      where: {
        firmId,
        status: 'COMPLETED',
        ...(clientFilter?.assignedToId && {
          client: { assignments: { some: { firmMemberId: clientFilter.assignedToId } } },
        }),
      },
      select: { id: true },
    });
    
    // Count runs that have non-matched items
    let gapsCount = 0;
    for (const run of runs) {
      const hasGaps = await prisma.reconciliationResult.count({
        where: {
          runId: run.id,
          bucket: { in: ['MISSING_IN_2B', 'MISSING_IN_BOOKS', 'AMOUNT_MISMATCH'] },
        },
      });
      if (hasGaps > 0) gapsCount++;
    }
    
    return gapsCount;
  }
  
  /**
   * Sum total ITC at risk from reconciliation gaps
   */
  async sumITCAtRisk(
    firmId: string,
    clientFilter?: ClientFilter
  ): Promise<number> {
    // Get all reconciliation runs with completed status and filter by client assignment
    const runs = await prisma.gSTReconciliationRun.findMany({
      where: {
        firmId,
        status: 'COMPLETED',
        ...(clientFilter?.assignedToId && {
          client: { assignments: { some: { firmMemberId: clientFilter.assignedToId } } },
        }),
      },
      select: {
        itcDifference: true,
      },
    });
    
    // Sum all positive ITC differences (represents ITC at risk)
    return runs.reduce((sum: number, run) => {
      const diff = run.itcDifference ? Number(run.itcDifference) : 0;
      return sum + (diff > 0 ? diff : 0);
    }, 0);
  }
  
  // ===========================================
  // List Methods (for Components)
  // ===========================================
  
  /**
   * Get overdue tasks with client info
   */
  async getOverdueTasks(
    firmId: string,
    limit: number,
    clientFilter?: ClientFilter
  ): Promise<RawComplianceTask[]> {
    const now = new Date();
    
    const tasks = await prisma.complianceTask.findMany({
      where: {
        firmId,
        deletedAt: null,
        status: { in: ['PENDING', 'IN_PROGRESS', 'OVERDUE'] },
        dueDate: { lt: now },
        ...(clientFilter?.assignedToId && {
          assignedToId: clientFilter.assignedToId,
        }),
      },
      include: {
        client: {
          select: { id: true, businessName: true },
        },
      },
      orderBy: { dueDate: 'asc' },
      take: limit,
    });
    
    return tasks.map((task) => ({
      id: task.id,
      clientId: task.clientId,
      clientName: task.client.businessName,
      title: task.title,
      taskType: task.taskType,
      dueDate: task.dueDate,
      status: task.status,
      priority: task.priority,
      assignedToId: task.assignedToId,
      assignedToName: null,
    }));
  }
  
  /**
   * Get upcoming tasks (due in next 7 days)
   */
  async getUpcomingTasks(
    firmId: string,
    limit: number,
    clientFilter?: ClientFilter
  ): Promise<RawComplianceTask[]> {
    const now = new Date();
    const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    
    const tasks = await prisma.complianceTask.findMany({
      where: {
        firmId,
        deletedAt: null,
        status: { in: ['PENDING', 'IN_PROGRESS'] },
        dueDate: { gte: now, lte: sevenDaysFromNow },
        ...(clientFilter?.assignedToId && {
          assignedToId: clientFilter.assignedToId,
        }),
      },
      include: {
        client: {
          select: { id: true, businessName: true },
        },
      },
      orderBy: { dueDate: 'asc' },
      take: limit,
    });
    
    return tasks.map((task) => ({
      id: task.id,
      clientId: task.clientId,
      clientName: task.client.businessName,
      title: task.title,
      taskType: task.taskType,
      dueDate: task.dueDate,
      status: task.status,
      priority: task.priority,
      assignedToId: task.assignedToId,
      assignedToName: null,
    }));
  }
  
  /**
   * Get active notices needing attention
   */
  async getActiveNotices(
    firmId: string,
    limit: number,
    clientFilter?: ClientFilter
  ): Promise<RawNotice[]> {
    const notices = await prisma.notice.findMany({
      where: {
        firmId,
        deletedAt: null,
        status: { notIn: ['CLOSED', 'RESPONSE_SUBMITTED'] },
        ...(clientFilter?.assignedToId && {
          client: { assignments: { some: { firmMemberId: clientFilter.assignedToId } } },
        }),
      },
      include: {
        client: {
          select: { id: true, businessName: true },
        },
        analyses: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { riskLevel: true },
        },
      },
      orderBy: [
        { dueDate: 'asc' },
        { receivedDate: 'desc' },
      ],
      take: limit,
    });
    
    return notices.map((notice) => ({
      id: notice.id,
      clientId: notice.clientId,
      clientName: notice.client.businessName,
      title: notice.title || `${notice.noticeType} Notice`,
      noticeType: notice.noticeType,
      department: notice.department,
      dueDate: notice.dueDate,
      status: notice.status,
      riskLevel: notice.analyses[0]?.riskLevel || null,
    }));
  }
  
  /**
   * Get pending GST returns
   */
  async getPendingGSTReturns(
    firmId: string,
    limit: number,
    clientFilter?: ClientFilter
  ): Promise<RawGSTReturn[]> {
    const returns = await prisma.gSTReturn.findMany({
      where: {
        firmId,
        deletedAt: null,
        status: { in: ['DRAFT', 'PREPARED'] },
        ...(clientFilter?.assignedToId && {
          client: { assignments: { some: { firmMemberId: clientFilter.assignedToId } } },
        }),
      },
      include: {
        client: {
          select: { id: true, businessName: true, gstin: true },
        },
      },
      orderBy: { dueDate: 'asc' },
      take: limit,
    });
    
    return returns.map((ret) => ({
      id: ret.id,
      clientId: ret.clientId,
      clientName: ret.client.businessName,
      gstin: ret.client.gstin || '',
      returnType: ret.returnType,
      period: ret.period,
      status: ret.status,
      dueDate: ret.dueDate,
    }));
  }
  
  /**
   * Get reconciliation runs with issues
   */
  async getReconciliationIssues(
    firmId: string,
    limit: number,
    clientFilter?: ClientFilter
  ): Promise<RawReconciliation[]> {
    const runs = await prisma.gSTReconciliationRun.findMany({
      where: {
        firmId,
        status: 'COMPLETED',
        ...(clientFilter?.assignedToId && {
          client: { assignments: { some: { firmMemberId: clientFilter.assignedToId } } },
        }),
      },
      include: {
        client: {
          select: { id: true, businessName: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit * 2, // Fetch more than needed to filter
    });
    
    // Aggregate item counts for each run
    const issueDetails: RawReconciliation[] = [];
    
    for (const run of runs) {
      const bucketCounts = await prisma.reconciliationResult.groupBy({
        by: ['bucket'],
        where: { runId: run.id },
        _count: { id: true },
      });
      
      const missingIn2B = bucketCounts.find(b => b.bucket === 'MISSING_IN_2B');
      const missingInBooks = bucketCounts.find(b => b.bucket === 'MISSING_IN_BOOKS');
      const amountMismatch = bucketCounts.find(b => b.bucket === 'AMOUNT_MISMATCH');
      
      // Only include if there are actual issues
      if (missingIn2B || missingInBooks || amountMismatch) {
        issueDetails.push({
          id: run.id,
          clientId: run.clientId,
          clientName: run.client.businessName,
          period: run.period,
          missingIn2BCount: missingIn2B?._count?.id || 0,
          missingInBooksCount: missingInBooks?._count?.id || 0,
          amountMismatchCount: amountMismatch?._count?.id || 0,
          missingIn2BAmount: run.itcDifference ? Number(run.itcDifference) : 0,
        });
        
        if (issueDetails.length >= limit) break;
      }
    }
    
    return issueDetails;
  }
  
  // ===========================================
  // Aggregated Data (for Risk Engine)
  // ===========================================
  
  /**
   * Get all data needed for risk computation
   * Single method to minimize round trips
   */
  async getAggregatedRiskData(
    firmId: string,
    clientFilter?: ClientFilter
  ): Promise<AggregatedRiskData> {
    const startTime = Date.now();
    
    const [
      overdueTasks,
      upcomingTasks,
      activeNotices,
      pendingReturns,
      reconciliationIssues,
    ] = await Promise.all([
      this.getOverdueTasks(firmId, 50, clientFilter),
      this.getUpcomingTasks(firmId, 50, clientFilter),
      this.getActiveNotices(firmId, 50, clientFilter),
      this.getPendingGSTReturns(firmId, 50, clientFilter),
      this.getReconciliationIssues(firmId, 20, clientFilter),
    ]);
    
    const duration = Date.now() - startTime;
    
    logger.debug({
      module: 'dashboard',
      action: 'AGGREGATE_DATA',
      firmId,
      overdueTasks: overdueTasks.length,
      upcomingTasks: upcomingTasks.length,
      activeNotices: activeNotices.length,
      pendingReturns: pendingReturns.length,
      reconciliationIssues: reconciliationIssues.length,
      durationMs: duration,
    }, 'Aggregated dashboard data');
    
    return {
      overdueTasks,
      upcomingTasks,
      activeNotices,
      pendingReturns,
      reconciliationIssues,
    };
  }
  
  // ===========================================
  // Staff Workload
  // ===========================================
  
  /**
   * Get workload for all staff members
   */
  async getStaffWorkload(firmId: string): Promise<StaffWorkload[]> {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    
    // Get all staff members
    const members = await prisma.firmMember.findMany({
      where: {
        firmId,
        deletedAt: null,
        isActive: true,
        role: 'CA_STAFF',
      },
      include: {
        user: {
          select: { id: true, name: true, email: true },
        },
        clientAssignments: {
          where: { deletedAt: null },
          select: { clientId: true },
        },
      },
    });
    
    const workloads: StaffWorkload[] = [];
    
    for (const member of members) {
      // Count tasks
      const [pendingTasks, overdueTasks, completedThisMonth, totalCapacity] = await Promise.all([
        prisma.complianceTask.count({
          where: {
            firmId,
            assignedToId: member.id,
            deletedAt: null,
            status: { in: ['PENDING', 'IN_PROGRESS'] },
          },
        }),
        prisma.complianceTask.count({
          where: {
            firmId,
            assignedToId: member.id,
            deletedAt: null,
            status: { in: ['PENDING', 'IN_PROGRESS', 'OVERDUE'] },
            dueDate: { lt: now },
          },
        }),
        prisma.complianceTask.count({
          where: {
            firmId,
            assignedToId: member.id,
            deletedAt: null,
            status: 'COMPLETED',
            completedAt: { gte: startOfMonth },
          },
        }),
        // Total tasks assigned this month (for utilization calc)
        prisma.complianceTask.count({
          where: {
            firmId,
            assignedToId: member.id,
            deletedAt: null,
            createdAt: { gte: startOfMonth },
          },
        }),
      ]);
      
      // Calculate utilization (completed / total * 100)
      const utilizationPercent = totalCapacity > 0
        ? Math.round((completedThisMonth / totalCapacity) * 100)
        : 0;
      
      workloads.push({
        staffId: member.id,
        staffName: member.user.name || 'Unknown',
        email: member.user.email,
        assignedClients: member.clientAssignments.length,
        pendingTasks,
        overdueTasks,
        completedThisMonth,
        utilizationPercent: Math.min(utilizationPercent, 100),
      });
    }
    
    // Sort by overdue tasks DESC, then by pending tasks DESC
    workloads.sort((a, b) => {
      if (b.overdueTasks !== a.overdueTasks) {
        return b.overdueTasks - a.overdueTasks;
      }
      return b.pendingTasks - a.pendingTasks;
    });
    
    return workloads;
  }
}
