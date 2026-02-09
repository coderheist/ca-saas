// ===========================================
// Dashboard Module - Risk Engine
// ===========================================
// Aggregates signals from multiple modules
// Computes risk scores DETERMINISTICALLY
// ===========================================

import { logger } from '@/infrastructure/logging/logger';
import {
  type PriorityItem,
  type OverdueTask,
  type NoticeAlert,
  type GSTFilingStatus,
  type ReconciliationWarning,
  type DashboardUserContext,
  RiskCategoryEnum,
} from './dashboard.types';
import {
  RISK_SCORES,
  calculateDueDateScore,
  getUrgencyFromScore,
  getActionType,
  generateActionLink,
  CATEGORY_MESSAGES,
} from './priority.rules';

// ===========================================
// Input Types (from Repository)
// ===========================================

export interface RawComplianceTask {
  id: string;
  clientId: string;
  clientName: string;
  title: string;
  taskType: string;
  dueDate: Date;
  status: string;
  priority: string;
  assignedToId: string | null;
  assignedToName: string | null;
}

export interface RawNotice {
  id: string;
  clientId: string;
  clientName: string;
  title: string;
  noticeType: string;
  department: string;
  dueDate: Date | null;
  status: string;
  riskLevel: string | null;
}

export interface RawGSTReturn {
  id: string;
  clientId: string;
  clientName: string;
  gstin: string;
  returnType: string;
  period: string;
  status: string;
  dueDate: Date;
}

export interface RawReconciliation {
  id: string;
  clientId: string;
  clientName: string;
  period: string;
  missingIn2BCount: number;
  missingInBooksCount: number;
  amountMismatchCount: number;
  missingIn2BAmount: number;
}

// ===========================================
// Aggregated Data Type
// ===========================================

export interface AggregatedRiskData {
  overdueTasks: RawComplianceTask[];
  upcomingTasks: RawComplianceTask[];
  activeNotices: RawNotice[];
  pendingReturns: RawGSTReturn[];
  reconciliationIssues: RawReconciliation[];
}

// ===========================================
// Risk Engine Class
// ===========================================

export class RiskEngine {
  private readonly context: DashboardUserContext;
  private readonly now: Date;
  
  constructor(context: DashboardUserContext) {
    this.context = context;
    this.now = new Date();
  }
  
  /**
   * Main entry point: compute all priorities from aggregated data
   * Returns sorted list of actionable items
   */
  computePriorities(data: AggregatedRiskData): PriorityItem[] {
    const startTime = Date.now();
    const priorities: PriorityItem[] = [];
    
    // Process each data source
    priorities.push(...this.processOverdueTasks(data.overdueTasks));
    priorities.push(...this.processUpcomingTasks(data.upcomingTasks));
    priorities.push(...this.processNotices(data.activeNotices));
    priorities.push(...this.processPendingReturns(data.pendingReturns));
    priorities.push(...this.processReconciliationIssues(data.reconciliationIssues));
    
    // Sort by risk score DESC (highest risk first)
    priorities.sort((a, b) => b.riskScore - a.riskScore);
    
    const duration = Date.now() - startTime;
    logger.info({
      module: 'dashboard',
      action: 'COMPUTE_PRIORITIES',
      firmId: this.context.firmId,
      priorityCount: priorities.length,
      durationMs: duration,
    }, 'Computed priorities');
    
    return priorities;
  }
  
  /**
   * Process overdue compliance tasks
   * These always get highest scores
   */
  private processOverdueTasks(tasks: RawComplianceTask[]): PriorityItem[] {
    return tasks.map((task) => {
      const daysOverdue = this.calculateDaysOverdue(task.dueDate);
      let score: number = RISK_SCORES.TASK_OVERDUE;
      
      // Add priority modifier
      if (task.priority === 'URGENT') {
        score += RISK_SCORES.PRIORITY_URGENT;
      } else if (task.priority === 'HIGH') {
        score += RISK_SCORES.PRIORITY_HIGH;
      }
      
      // Cap at 100
      score = Math.min(score, 100);
      
      const message = CATEGORY_MESSAGES.COMPLIANCE_OVERDUE({ daysOverdue });
      
      return {
        id: `task-${task.id}`,
        clientId: task.clientId,
        clientName: task.clientName,
        category: RiskCategoryEnum.COMPLIANCE_OVERDUE,
        urgency: getUrgencyFromScore(score),
        riskScore: score,
        title: task.title,
        message,
        dueDate: task.dueDate,
        daysUntilDue: -daysOverdue,
        actionType: getActionType('TASK', RiskCategoryEnum.COMPLIANCE_OVERDUE),
        link: generateActionLink('TASK', task.id, task.clientId),
        sourceId: task.id,
        sourceType: 'TASK',
        createdAt: this.now,
      };
    });
  }
  
  /**
   * Process upcoming tasks (due within 7 days)
   */
  private processUpcomingTasks(tasks: RawComplianceTask[]): PriorityItem[] {
    return tasks.map((task) => {
      const daysUntilDue = this.calculateDaysUntilDue(task.dueDate);
      let score = calculateDueDateScore(daysUntilDue, true);
      
      // Add priority modifier
      if (task.priority === 'URGENT') {
        score += RISK_SCORES.PRIORITY_URGENT;
      } else if (task.priority === 'HIGH') {
        score += RISK_SCORES.PRIORITY_HIGH;
      }
      
      score = Math.min(score, 100);
      
      const message = CATEGORY_MESSAGES.COMPLIANCE_OVERDUE({ 
        daysOverdue: daysUntilDue <= 0 ? Math.abs(daysUntilDue) : 0 
      });
      
      return {
        id: `task-${task.id}`,
        clientId: task.clientId,
        clientName: task.clientName,
        category: daysUntilDue <= 0 ? RiskCategoryEnum.COMPLIANCE_OVERDUE : RiskCategoryEnum.PENALTY_RISK,
        urgency: getUrgencyFromScore(score),
        riskScore: score,
        title: task.title,
        message: daysUntilDue > 0 ? `Due in ${daysUntilDue} day${daysUntilDue > 1 ? 's' : ''}` : message,
        dueDate: task.dueDate,
        daysUntilDue,
        actionType: getActionType('TASK', RiskCategoryEnum.PENALTY_RISK),
        link: generateActionLink('TASK', task.id, task.clientId),
        sourceId: task.id,
        sourceType: 'TASK',
        createdAt: this.now,
      };
    });
  }
  
  /**
   * Process notices requiring attention
   */
  private processNotices(notices: RawNotice[]): PriorityItem[] {
    return notices
      .filter((notice) => notice.status !== 'CLOSED' && notice.status !== 'RESPONSE_SUBMITTED')
      .map((notice) => {
        const daysUntilDue = notice.dueDate 
          ? this.calculateDaysUntilDue(notice.dueDate)
          : null;
        
        let score = 0;
        
        // Score based on due date
        if (daysUntilDue !== null) {
          score = calculateDueDateScore(daysUntilDue, false);
        } else {
          // No due date - medium priority
          score = 20;
        }
        
        // Add risk level modifier
        if (notice.riskLevel === 'CRITICAL') {
          score += RISK_SCORES.NOTICE_CRITICAL_RISK;
        } else if (notice.riskLevel === 'HIGH') {
          score += RISK_SCORES.NOTICE_HIGH_RISK;
        }
        
        score = Math.min(score, 100);
        
        const message = CATEGORY_MESSAGES.NOTICE_DEADLINE({ daysUntilDue });
        
        return {
          id: `notice-${notice.id}`,
          clientId: notice.clientId,
          clientName: notice.clientName,
          category: RiskCategoryEnum.NOTICE_DEADLINE,
          urgency: getUrgencyFromScore(score),
          riskScore: score,
          title: notice.title,
          message,
          dueDate: notice.dueDate,
          daysUntilDue,
          actionType: getActionType('NOTICE', RiskCategoryEnum.NOTICE_DEADLINE),
          link: generateActionLink('NOTICE', notice.id, notice.clientId),
          sourceId: notice.id,
          sourceType: 'NOTICE',
          createdAt: this.now,
        };
      });
  }
  
  /**
   * Process pending GST returns
   */
  private processPendingReturns(returns: RawGSTReturn[]): PriorityItem[] {
    return returns
      .filter((ret) => ret.status !== 'FILED')
      .map((ret) => {
        const daysUntilDue = this.calculateDaysUntilDue(ret.dueDate);
        let score = 0;
        
        // Score based on days until due
        if (daysUntilDue <= 0) {
          score = RISK_SCORES.GST_UNFILED_DUE_TODAY;
        } else if (daysUntilDue <= 3) {
          score = RISK_SCORES.GST_UNFILED_DUE_IN_3_DAYS;
        } else if (daysUntilDue <= 5) {
          score = RISK_SCORES.GST_UNFILED_DUE_IN_5_DAYS;
        } else if (daysUntilDue <= 7) {
          score = RISK_SCORES.GST_UNFILED_DUE_IN_7_DAYS;
        }
        
        score = Math.min(score, 100);
        
        const message = CATEGORY_MESSAGES.GST_FILING_DUE({ 
          daysUntilDue, 
          returnType: ret.returnType 
        });
        
        return {
          id: `return-${ret.id}`,
          clientId: ret.clientId,
          clientName: ret.clientName,
          category: RiskCategoryEnum.GST_FILING_DUE,
          urgency: getUrgencyFromScore(score),
          riskScore: score,
          title: `${ret.returnType} - ${ret.period}`,
          message,
          dueDate: ret.dueDate,
          daysUntilDue,
          actionType: getActionType('RETURN', RiskCategoryEnum.GST_FILING_DUE),
          link: generateActionLink('RETURN', ret.id, ret.clientId),
          sourceId: ret.id,
          sourceType: 'RETURN',
          createdAt: this.now,
        };
      });
  }
  
  /**
   * Process reconciliation issues
   */
  private processReconciliationIssues(issues: RawReconciliation[]): PriorityItem[] {
    return issues
      .filter((issue) => 
        issue.missingIn2BCount > 0 || 
        issue.missingInBooksCount > 0 || 
        issue.amountMismatchCount > 0
      )
      .map((issue) => {
        let score = 0;
        
        // Score based on type of issue
        if (issue.missingIn2BCount > 0) {
          score += RISK_SCORES.RECON_MISSING_IN_2B;
        }
        if (issue.missingInBooksCount > 0) {
          score += RISK_SCORES.RECON_MISSING_IN_BOOKS;
        }
        if (issue.amountMismatchCount > 0) {
          score += RISK_SCORES.RECON_AMOUNT_MISMATCH;
        }
        
        // Large amount at risk modifier (> 1 lakh)
        if (issue.missingIn2BAmount > 100000) {
          score += RISK_SCORES.RECON_LARGE_AMOUNT_AT_RISK;
        }
        
        score = Math.min(score, 100);
        
        const message = CATEGORY_MESSAGES.RECONCILIATION_GAP({ 
          itcAtRisk: issue.missingIn2BAmount 
        });
        
        return {
          id: `recon-${issue.id}`,
          clientId: issue.clientId,
          clientName: issue.clientName,
          category: RiskCategoryEnum.RECONCILIATION_GAP,
          urgency: getUrgencyFromScore(score),
          riskScore: score,
          title: `Reconciliation Issues - ${issue.period}`,
          message,
          dueDate: null,
          daysUntilDue: null,
          actionType: getActionType('RECONCILIATION', RiskCategoryEnum.RECONCILIATION_GAP),
          link: generateActionLink('RECONCILIATION', issue.id, issue.clientId),
          sourceId: issue.id,
          sourceType: 'RECONCILIATION',
          createdAt: this.now,
        };
      });
  }
  
  // ===========================================
  // Helper Methods
  // ===========================================
  
  private calculateDaysOverdue(dueDate: Date): number {
    const diff = this.now.getTime() - dueDate.getTime();
    return Math.floor(diff / (1000 * 60 * 60 * 24));
  }
  
  private calculateDaysUntilDue(dueDate: Date): number {
    const diff = dueDate.getTime() - this.now.getTime();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  }
}

// ===========================================
// Transform Functions (for UI components)
// ===========================================

/**
 * Transform raw tasks to OverdueTask type for UI
 */
export function transformToOverdueTasks(tasks: RawComplianceTask[]): OverdueTask[] {
  const now = new Date();
  
  return tasks.map((task) => {
    const daysOverdue = Math.floor(
      (now.getTime() - task.dueDate.getTime()) / (1000 * 60 * 60 * 24)
    );
    
    return {
      id: task.id,
      title: task.title,
      clientId: task.clientId,
      clientName: task.clientName,
      taskType: task.taskType,
      dueDate: task.dueDate,
      daysOverdue,
      priority: task.priority,
      assignedTo: task.assignedToName,
      link: generateActionLink('TASK', task.id, task.clientId),
    };
  });
}

/**
 * Transform raw notices to NoticeAlert type for UI
 */
export function transformToNoticeAlerts(notices: RawNotice[]): NoticeAlert[] {
  const now = new Date();
  
  return notices.map((notice) => {
    const daysUntilDue = notice.dueDate
      ? Math.ceil((notice.dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
      : null;
    
    return {
      id: notice.id,
      clientId: notice.clientId,
      clientName: notice.clientName,
      noticeType: notice.noticeType,
      department: notice.department,
      title: notice.title,
      dueDate: notice.dueDate,
      daysUntilDue,
      riskLevel: notice.riskLevel || 'MEDIUM',
      status: notice.status,
      link: generateActionLink('NOTICE', notice.id, notice.clientId),
    };
  });
}

/**
 * Transform raw returns to GSTFilingStatus type for UI
 */
export function transformToGSTFilingStatus(returns: RawGSTReturn[]): GSTFilingStatus[] {
  const now = new Date();
  
  return returns.map((ret) => {
    const daysUntilDue = Math.ceil(
      (ret.dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
    );
    
    return {
      clientId: ret.clientId,
      clientName: ret.clientName,
      gstin: ret.gstin,
      period: ret.period,
      returnType: ret.returnType,
      status: ret.status as 'DRAFT' | 'PREPARED' | 'FILED',
      dueDate: ret.dueDate,
      daysUntilDue,
      link: generateActionLink('RETURN', ret.id, ret.clientId),
    };
  });
}

/**
 * Transform raw reconciliations to ReconciliationWarning type for UI
 */
export function transformToReconciliationWarnings(
  issues: RawReconciliation[]
): ReconciliationWarning[] {
  return issues.map((issue) => ({
    id: issue.id,
    clientId: issue.clientId,
    clientName: issue.clientName,
    period: issue.period,
    totalMissingIn2B: issue.missingIn2BCount,
    totalMissingInBooks: issue.missingInBooksCount,
    amountMismatchCount: issue.amountMismatchCount,
    itcAtRisk: issue.missingIn2BAmount,
    link: generateActionLink('RECONCILIATION', issue.id, issue.clientId),
  }));
}
