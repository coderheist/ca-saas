// ===========================================
// Dashboard Module - Type Definitions
// ===========================================
// Core types for CA Dashboard & Risk Prioritization
// ===========================================

import { z } from 'zod';
import type { FirmRole } from '@/domain/identity/identity.types';

// ===========================================
// Enums
// ===========================================

export const RiskCategoryEnum = {
  COMPLIANCE_OVERDUE: 'COMPLIANCE_OVERDUE',
  NOTICE_DEADLINE: 'NOTICE_DEADLINE',
  GST_FILING_DUE: 'GST_FILING_DUE',
  RECONCILIATION_GAP: 'RECONCILIATION_GAP',
  PENALTY_RISK: 'PENALTY_RISK',
  ITC_AT_RISK: 'ITC_AT_RISK',
} as const;

export type RiskCategory = keyof typeof RiskCategoryEnum;

export const UrgencyLevelEnum = {
  CRITICAL: 'CRITICAL', // Act today
  HIGH: 'HIGH',         // Act within 24-48 hours
  MEDIUM: 'MEDIUM',     // Act this week
  LOW: 'LOW',           // Monitor
} as const;

export type UrgencyLevel = keyof typeof UrgencyLevelEnum;

export const ActionTypeEnum = {
  FILE_RETURN: 'FILE_RETURN',
  RESPOND_NOTICE: 'RESPOND_NOTICE',
  COMPLETE_TASK: 'COMPLETE_TASK',
  REVIEW_RECONCILIATION: 'REVIEW_RECONCILIATION',
  REVIEW_GAP: 'REVIEW_GAP',
  RESOLVE_MISMATCH: 'RESOLVE_MISMATCH',
} as const;

export type ActionType = keyof typeof ActionTypeEnum;

// ===========================================
// Core Domain Types
// ===========================================

/**
 * A single actionable priority item for the CA
 * This is WHAT the CA should act on
 */
export interface PriorityItem {
  id: string;
  clientId: string;
  clientName: string;
  category: RiskCategory;
  urgency: UrgencyLevel;
  riskScore: number; // 0-100, higher = more urgent
  title: string;
  message: string;
  dueDate: Date | null;
  daysUntilDue: number | null;
  actionType: ActionType;
  link: string; // URL to act on this
  sourceId: string; // ID of the source entity (task, notice, return)
  sourceType: 'TASK' | 'NOTICE' | 'RETURN' | 'RECONCILIATION';
  createdAt: Date;
}

/**
 * Dashboard summary statistics
 * Quick counts for the CA to assess workload
 */
export interface DashboardSummary {
  // Counts
  overdueTasks: number;
  highRiskItems: number;
  pendingNotices: number;
  upcomingDeadlines: number; // Due in next 7 days
  
  // GST-specific
  pendingGSTReturns: number;
  unfieldReturnsNearDue: number; // Due in next 5 days
  
  // Reconciliation
  reconciliationGaps: number; // Runs with mismatches
  totalITCAtRisk: number; // Amount in rupees
  
  // Meta
  lastUpdatedAt: Date;
  firmId: string;
}

/**
 * Staff workload summary (CA_OWNER only)
 */
export interface StaffWorkload {
  staffId: string;
  staffName: string;
  email: string;
  assignedClients: number;
  pendingTasks: number;
  overdueTasks: number;
  completedThisMonth: number;
  utilizationPercent: number;
}

/**
 * Overdue compliance task for display
 */
export interface OverdueTask {
  id: string;
  title: string;
  clientId: string;
  clientName: string;
  taskType: string;
  dueDate: Date;
  daysOverdue: number;
  priority: string;
  assignedTo: string | null;
  link: string;
}

/**
 * Notice requiring attention
 */
export interface NoticeAlert {
  id: string;
  clientId: string;
  clientName: string;
  noticeType: string;
  department: string;
  title: string;
  dueDate: Date | null;
  daysUntilDue: number | null;
  riskLevel: string;
  status: string;
  link: string;
}

/**
 * GST filing status for a client
 */
export interface GSTFilingStatus {
  clientId: string;
  clientName: string;
  gstin: string;
  period: string;
  returnType: string;
  status: 'DRAFT' | 'PREPARED' | 'FILED';
  dueDate: Date;
  daysUntilDue: number;
  link: string;
}

/**
 * Reconciliation warning
 */
export interface ReconciliationWarning {
  id: string;
  clientId: string;
  clientName: string;
  period: string;
  totalMissingIn2B: number;
  totalMissingInBooks: number;
  amountMismatchCount: number;
  itcAtRisk: number;
  link: string;
}

// ===========================================
// User Context for Dashboard
// ===========================================

export interface DashboardUserContext {
  userId: string;
  firmId: string;
  role: FirmRole;
  staffId?: string; // For CA_STAFF, their member ID
}

// ===========================================
// API Response Types
// ===========================================

export interface DashboardSummaryResponse {
  success: true;
  data: DashboardSummary;
}

export interface PrioritiesResponse {
  success: true;
  data: {
    priorities: PriorityItem[];
    totalCount: number;
    lastUpdatedAt: Date;
  };
}

export interface StaffLoadResponse {
  success: true;
  data: {
    staff: StaffWorkload[];
    totalStaff: number;
    firmUtilization: number;
  };
}

// ===========================================
// Validation Schemas
// ===========================================

export const DashboardQuerySchema = z.object({
  limit: z.coerce.number().min(1).max(50).default(20),
  urgency: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']).optional(),
  category: z.enum([
    'COMPLIANCE_OVERDUE',
    'NOTICE_DEADLINE',
    'GST_FILING_DUE',
    'RECONCILIATION_GAP',
    'PENALTY_RISK',
    'ITC_AT_RISK',
  ]).optional(),
  clientId: z.string().optional(),
});

export type DashboardQuery = z.infer<typeof DashboardQuerySchema>;

// ===========================================
// Error Types
// ===========================================

export class DashboardAccessDeniedError extends Error {
  constructor(message: string = 'Access denied to dashboard') {
    super(message);
    this.name = 'DashboardAccessDeniedError';
  }
}

export class DashboardDataError extends Error {
  constructor(message: string = 'Failed to load dashboard data') {
    super(message);
    this.name = 'DashboardDataError';
  }
}
