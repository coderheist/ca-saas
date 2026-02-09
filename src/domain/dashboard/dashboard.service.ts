// ===========================================
// Dashboard Module - Service Layer
// ===========================================
// Orchestrates data aggregation and risk computation
// This is read-only - no writes allowed
// ===========================================

import { logger } from '@/infrastructure/logging/logger';
import { DashboardRepository } from '@/infrastructure/db/dashboard.repository';
import { isDashboardEnabled } from '@/infrastructure/feature-flags/dashboard.flag';
import {
  type DashboardSummary,
  type PriorityItem,
  type DashboardUserContext,
  type DashboardQuery,
  type StaffWorkload,
  type OverdueTask,
  type NoticeAlert,
  type GSTFilingStatus,
  type ReconciliationWarning,
  DashboardAccessDeniedError,
  DashboardDataError,
} from './dashboard.types';
import {
  RiskEngine,
  transformToOverdueTasks,
  transformToNoticeAlerts,
  transformToGSTFilingStatus,
  transformToReconciliationWarnings,
} from './risk.engine';
import {
  canAccessDashboard,
  canViewStaffLoad,
  canViewAllFirmData,
} from './priority.rules';

// ===========================================
// Dashboard Service
// ===========================================

export class DashboardService {
  private readonly repository: DashboardRepository;
  
  constructor(repository?: DashboardRepository) {
    this.repository = repository || new DashboardRepository();
  }
  
  // ===========================================
  // Summary (Quick Stats)
  // ===========================================
  
  /**
   * Get dashboard summary statistics
   * Fast overview of the CA's workload
   */
  async getSummary(context: DashboardUserContext): Promise<DashboardSummary> {
    this.validateAccess(context);
    
    const startTime = Date.now();
    
    try {
      // Determine filter based on role
      const clientFilter = canViewAllFirmData(context.role)
        ? undefined
        : { assignedToId: context.userId };
      
      // Fetch all counts in parallel
      const [
        overdueTasks,
        highRiskItems,
        pendingNotices,
        upcomingDeadlines,
        pendingGSTReturns,
        unfieldReturnsNearDue,
        reconciliationGaps,
        totalITCAtRisk,
      ] = await Promise.all([
        this.repository.countOverdueTasks(context.firmId, clientFilter),
        this.repository.countHighRiskItems(context.firmId, clientFilter),
        this.repository.countPendingNotices(context.firmId, clientFilter),
        this.repository.countUpcomingDeadlines(context.firmId, 7, clientFilter),
        this.repository.countPendingGSTReturns(context.firmId, clientFilter),
        this.repository.countUnfiledReturnsNearDue(context.firmId, 5, clientFilter),
        this.repository.countReconciliationGaps(context.firmId, clientFilter),
        this.repository.sumITCAtRisk(context.firmId, clientFilter),
      ]);
      
      const duration = Date.now() - startTime;
      
      logger.info({
        module: 'dashboard',
        action: 'GET_SUMMARY',
        firmId: context.firmId,
        userId: context.userId,
        role: context.role,
        durationMs: duration,
      }, 'Dashboard summary retrieved');
      
      return {
        overdueTasks,
        highRiskItems,
        pendingNotices,
        upcomingDeadlines,
        pendingGSTReturns,
        unfieldReturnsNearDue,
        reconciliationGaps,
        totalITCAtRisk,
        lastUpdatedAt: new Date(),
        firmId: context.firmId,
      };
    } catch (error) {
      logger.error({
        module: 'dashboard',
        action: 'GET_SUMMARY_ERROR',
        firmId: context.firmId,
        error: error instanceof Error ? error.message : 'Unknown error',
      }, 'Failed to get dashboard summary');
      
      throw new DashboardDataError('Failed to load dashboard summary');
    }
  }
  
  // ===========================================
  // Priorities (Risk-Ranked Actions)
  // ===========================================
  
  /**
   * Get prioritized action list
   * This is the core value of the dashboard
   */
  async getPriorities(
    context: DashboardUserContext,
    query?: DashboardQuery
  ): Promise<{ priorities: PriorityItem[]; totalCount: number }> {
    this.validateAccess(context);
    
    const limit = query?.limit || 20;
    const startTime = Date.now();
    
    try {
      // Determine filter based on role
      const clientFilter = canViewAllFirmData(context.role)
        ? undefined
        : { assignedToId: context.userId };
      
      // Fetch aggregated data from repository
      const data = await this.repository.getAggregatedRiskData(
        context.firmId,
        clientFilter
      );
      
      // Compute priorities using risk engine
      const engine = new RiskEngine(context);
      let priorities = engine.computePriorities(data);
      
      // Apply filters if specified
      if (query?.urgency) {
        priorities = priorities.filter(p => p.urgency === query.urgency);
      }
      if (query?.category) {
        priorities = priorities.filter(p => p.category === query.category);
      }
      if (query?.clientId) {
        priorities = priorities.filter(p => p.clientId === query.clientId);
      }
      
      const totalCount = priorities.length;
      
      // Apply limit
      priorities = priorities.slice(0, limit);
      
      const duration = Date.now() - startTime;
      
      logger.info({
        module: 'dashboard',
        action: 'GET_PRIORITIES',
        firmId: context.firmId,
        userId: context.userId,
        role: context.role,
        priorityCount: priorities.length,
        totalCount,
        durationMs: duration,
      }, 'Priorities retrieved');
      
      return { priorities, totalCount };
    } catch (error) {
      logger.error({
        module: 'dashboard',
        action: 'GET_PRIORITIES_ERROR',
        firmId: context.firmId,
        error: error instanceof Error ? error.message : 'Unknown error',
      }, 'Failed to get priorities');
      
      throw new DashboardDataError('Failed to load priorities');
    }
  }
  
  // ===========================================
  // Component-Specific Data
  // ===========================================
  
  /**
   * Get overdue tasks for the OverdueTasks component
   */
  async getOverdueTasks(
    context: DashboardUserContext,
    limit: number = 10
  ): Promise<OverdueTask[]> {
    this.validateAccess(context);
    
    const clientFilter = canViewAllFirmData(context.role)
      ? undefined
      : { assignedToId: context.userId };
    
    const tasks = await this.repository.getOverdueTasks(
      context.firmId,
      limit,
      clientFilter
    );
    
    return transformToOverdueTasks(tasks);
  }
  
  /**
   * Get notice alerts for the NoticesPanel component
   */
  async getNoticeAlerts(
    context: DashboardUserContext,
    limit: number = 10
  ): Promise<NoticeAlert[]> {
    this.validateAccess(context);
    
    const clientFilter = canViewAllFirmData(context.role)
      ? undefined
      : { assignedToId: context.userId };
    
    const notices = await this.repository.getActiveNotices(
      context.firmId,
      limit,
      clientFilter
    );
    
    return transformToNoticeAlerts(notices);
  }
  
  /**
   * Get GST filing status for the GSTStatusSnapshot component
   */
  async getGSTFilingStatus(
    context: DashboardUserContext,
    limit: number = 10
  ): Promise<GSTFilingStatus[]> {
    this.validateAccess(context);
    
    const clientFilter = canViewAllFirmData(context.role)
      ? undefined
      : { assignedToId: context.userId };
    
    const returns = await this.repository.getPendingGSTReturns(
      context.firmId,
      limit,
      clientFilter
    );
    
    return transformToGSTFilingStatus(returns);
  }
  
  /**
   * Get reconciliation warnings for the Reconciliation section
   */
  async getReconciliationWarnings(
    context: DashboardUserContext,
    limit: number = 10
  ): Promise<ReconciliationWarning[]> {
    this.validateAccess(context);
    
    const clientFilter = canViewAllFirmData(context.role)
      ? undefined
      : { assignedToId: context.userId };
    
    const issues = await this.repository.getReconciliationIssues(
      context.firmId,
      limit,
      clientFilter
    );
    
    return transformToReconciliationWarnings(issues);
  }
  
  // ===========================================
  // Staff Workload (CA_OWNER only)
  // ===========================================
  
  /**
   * Get staff workload summary
   * Only accessible to CA_OWNER
   */
  async getStaffWorkload(context: DashboardUserContext): Promise<{
    staff: StaffWorkload[];
    totalStaff: number;
    firmUtilization: number;
  }> {
    this.validateAccess(context);
    
    if (!canViewStaffLoad(context.role)) {
      throw new DashboardAccessDeniedError('Only firm owners can view staff workload');
    }
    
    try {
      const staff = await this.repository.getStaffWorkload(context.firmId);
      
      // Calculate firm-level utilization
      const totalStaff = staff.length;
      const firmUtilization = totalStaff > 0
        ? Math.round(
            staff.reduce((sum, s) => sum + s.utilizationPercent, 0) / totalStaff
          )
        : 0;
      
      logger.info({
        module: 'dashboard',
        action: 'GET_STAFF_WORKLOAD',
        firmId: context.firmId,
        staffCount: totalStaff,
        firmUtilization,
      }, 'Staff workload retrieved');
      
      return { staff, totalStaff, firmUtilization };
    } catch (error) {
      logger.error({
        module: 'dashboard',
        action: 'GET_STAFF_WORKLOAD_ERROR',
        firmId: context.firmId,
        error: error instanceof Error ? error.message : 'Unknown error',
      }, 'Failed to get staff workload');
      
      throw new DashboardDataError('Failed to load staff workload');
    }
  }
  
  // ===========================================
  // Validation
  // ===========================================
  
  private validateAccess(context: DashboardUserContext): void {
    // Check feature flag first
    if (!isDashboardEnabled()) {
      throw new DashboardDataError('Dashboard is temporarily unavailable');
    }
    
    // Check role access
    if (!canAccessDashboard(context.role)) {
      throw new DashboardAccessDeniedError(
        'Business clients do not have dashboard access'
      );
    }
    
    // Verify firm context
    if (!context.firmId) {
      throw new DashboardAccessDeniedError('No firm context');
    }
  }
}

// ===========================================
// Singleton Instance
// ===========================================

let dashboardServiceInstance: DashboardService | null = null;

export function getDashboardService(): DashboardService {
  if (!dashboardServiceInstance) {
    dashboardServiceInstance = new DashboardService();
  }
  return dashboardServiceInstance;
}
