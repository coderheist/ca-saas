// ===========================================
// Dashboard Module - Priority Rules
// ===========================================
// Deterministic rules for risk scoring
// These rules are EXPLICIT and AUDITABLE
// ===========================================

import type { RiskCategory, UrgencyLevel, ActionType } from './dashboard.types';

// ===========================================
// SCORING CONSTANTS
// ===========================================
// Higher score = more urgent
// Max theoretical score = 100

export const RISK_SCORES = {
  // Compliance Task Status
  TASK_OVERDUE: 50,
  TASK_DUE_TODAY: 40,
  TASK_DUE_TOMORROW: 30,
  TASK_DUE_IN_3_DAYS: 20,
  TASK_DUE_IN_7_DAYS: 10,
  
  // Notice Deadlines
  NOTICE_DUE_TODAY: 50,
  NOTICE_DUE_IN_3_DAYS: 40,
  NOTICE_DUE_IN_7_DAYS: 25,
  NOTICE_CRITICAL_RISK: 15, // Additional for CRITICAL risk notices
  NOTICE_HIGH_RISK: 10, // Additional for HIGH risk notices
  
  // GST Filing
  GST_UNFILED_DUE_TODAY: 45,
  GST_UNFILED_DUE_IN_3_DAYS: 30,
  GST_UNFILED_DUE_IN_5_DAYS: 20,
  GST_UNFILED_DUE_IN_7_DAYS: 10,
  
  // Reconciliation Issues
  RECON_MISSING_IN_2B: 30, // ITC at risk
  RECON_MISSING_IN_BOOKS: 20, // Compliance risk
  RECON_AMOUNT_MISMATCH: 15,
  RECON_LARGE_AMOUNT_AT_RISK: 20, // > 1 lakh ITC at risk
  
  // Priority Modifiers
  PRIORITY_URGENT: 10,
  PRIORITY_HIGH: 5,
  
  // Client Importance (if implemented)
  CLIENT_LARGE_TAXPAYER: 5,
} as const;

// ===========================================
// URGENCY THRESHOLDS
// ===========================================
// Maps score ranges to urgency levels

export const URGENCY_THRESHOLDS: Record<UrgencyLevel, { min: number; max: number }> = {
  CRITICAL: { min: 80, max: 100 },
  HIGH: { min: 50, max: 79 },
  MEDIUM: { min: 25, max: 49 },
  LOW: { min: 0, max: 24 },
};

// ===========================================
// CATEGORY MESSAGES
// ===========================================
// Human-readable messages for each risk category

export const CATEGORY_MESSAGES: Record<RiskCategory, (context: MessageContext) => string> = {
  COMPLIANCE_OVERDUE: (ctx) => 
    (ctx.daysOverdue ?? 0) > 0 
      ? `Overdue by ${ctx.daysOverdue} day${(ctx.daysOverdue ?? 0) > 1 ? 's' : ''}`
      : `Due today`,
  
  NOTICE_DEADLINE: (ctx) => {
    const days = ctx.daysUntilDue ?? null;
    return days !== null && days <= 0
      ? `Response deadline is TODAY`
      : days !== null && days <= 3
        ? `Response due in ${days} day${days > 1 ? 's' : ''}`
        : `Notice requires attention`;
  },
  
  GST_FILING_DUE: (ctx) => {
    const days = ctx.daysUntilDue ?? null;
    return days !== null && days <= 0
      ? `${ctx.returnType || 'GST Return'} due TODAY`
      : days !== null
        ? `${ctx.returnType || 'GST Return'} due in ${days} day${days > 1 ? 's' : ''}`
        : `GST filing pending`;
  },
  
  RECONCILIATION_GAP: (ctx) =>
    ctx.itcAtRisk 
      ? `₹${formatAmount(ctx.itcAtRisk)} ITC at risk due to reconciliation gaps`
      : `Reconciliation gaps found`,
  
  PENALTY_RISK: (ctx) =>
    `Penalty risk: ${ctx.reason || 'Delayed compliance'}`,
  
  ITC_AT_RISK: (ctx) =>
    `₹${formatAmount(ctx.itcAtRisk || 0)} ITC may be disallowed`,
};

interface MessageContext {
  daysOverdue?: number;
  daysUntilDue?: number | null;
  returnType?: string;
  itcAtRisk?: number;
  reason?: string;
}

// ===========================================
// ACTION MAPPING
// ===========================================
// Maps source type and category to action type

export function getActionType(
  sourceType: 'TASK' | 'NOTICE' | 'RETURN' | 'RECONCILIATION',
  category: RiskCategory
): ActionType {
  switch (sourceType) {
    case 'TASK':
      return 'COMPLETE_TASK';
    case 'NOTICE':
      return 'RESPOND_NOTICE';
    case 'RETURN':
      return 'FILE_RETURN';
    case 'RECONCILIATION':
      if (category === 'ITC_AT_RISK' || category === 'RECONCILIATION_GAP') {
        return 'REVIEW_RECONCILIATION';
      }
      return 'RESOLVE_MISMATCH';
    default:
      return 'COMPLETE_TASK';
  }
}

// ===========================================
// LINK GENERATION
// ===========================================
// Generates dashboard drill-down links

export function generateActionLink(
  sourceType: 'TASK' | 'NOTICE' | 'RETURN' | 'RECONCILIATION',
  sourceId: string,
  clientId: string
): string {
  switch (sourceType) {
    case 'TASK':
      return `/dashboard/compliance?taskId=${sourceId}&clientId=${clientId}`;
    case 'NOTICE':
      return `/dashboard/notices/${sourceId}`;
    case 'RETURN':
      return `/dashboard/gst-returns?returnId=${sourceId}&clientId=${clientId}`;
    case 'RECONCILIATION':
      return `/dashboard/gst-reconciliation?runId=${sourceId}&clientId=${clientId}`;
    default:
      return `/dashboard/clients/${clientId}`;
  }
}

// ===========================================
// SCORING HELPERS
// ===========================================

/**
 * Calculate score based on days until/past due date
 */
export function calculateDueDateScore(daysUntilDue: number, isTask: boolean): number {
  if (daysUntilDue < 0) {
    // Overdue
    return isTask ? RISK_SCORES.TASK_OVERDUE : RISK_SCORES.NOTICE_DUE_TODAY;
  }
  
  if (daysUntilDue === 0) {
    return isTask ? RISK_SCORES.TASK_DUE_TODAY : RISK_SCORES.NOTICE_DUE_TODAY;
  }
  
  if (daysUntilDue === 1) {
    return isTask ? RISK_SCORES.TASK_DUE_TOMORROW : RISK_SCORES.NOTICE_DUE_IN_3_DAYS;
  }
  
  if (daysUntilDue <= 3) {
    return isTask ? RISK_SCORES.TASK_DUE_IN_3_DAYS : RISK_SCORES.NOTICE_DUE_IN_3_DAYS;
  }
  
  if (daysUntilDue <= 7) {
    return isTask ? RISK_SCORES.TASK_DUE_IN_7_DAYS : RISK_SCORES.NOTICE_DUE_IN_7_DAYS;
  }
  
  return 0;
}

/**
 * Get urgency level from score
 */
export function getUrgencyFromScore(score: number): UrgencyLevel {
  if (score >= URGENCY_THRESHOLDS.CRITICAL.min) return 'CRITICAL';
  if (score >= URGENCY_THRESHOLDS.HIGH.min) return 'HIGH';
  if (score >= URGENCY_THRESHOLDS.MEDIUM.min) return 'MEDIUM';
  return 'LOW';
}

/**
 * Format amount in Indian number system
 */
function formatAmount(amount: number): string {
  if (amount >= 10000000) {
    return `${(amount / 10000000).toFixed(2)} Cr`;
  }
  if (amount >= 100000) {
    return `${(amount / 100000).toFixed(2)} L`;
  }
  if (amount >= 1000) {
    return `${(amount / 1000).toFixed(2)} K`;
  }
  return amount.toFixed(0);
}

// ===========================================
// VISIBILITY RULES
// ===========================================

/**
 * Check if user can access dashboard
 * BUSINESS_CLIENT has no dashboard access
 */
export function canAccessDashboard(role: string): boolean {
  return role !== 'BUSINESS_CLIENT';
}

/**
 * Check if user can see staff workload
 * Only CA_OWNER can see this
 */
export function canViewStaffLoad(role: string): boolean {
  return role === 'CA_OWNER';
}

/**
 * Check if user can see all firm data
 * CA_OWNER and CA_PARTNER see everything
 * CA_STAFF sees only assigned clients
 */
export function canViewAllFirmData(role: string): boolean {
  return role === 'CA_OWNER' || role === 'CA_PARTNER';
}
