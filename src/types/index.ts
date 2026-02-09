// ===========================================
// TypeScript Type Definitions
// ===========================================
// Shared types used across the application
// ===========================================

import type {
  Client,
  ComplianceTask,
  GSTReturn,
  GSTReconciliation,
  Notice,
  Firm,
  FirmMember,
  Subscription,
  FirmRole,
  TaskStatus,
  TaskPriority,
  GSTReturnStatus,
  NoticeStatus,
  RiskLevel,
} from '@prisma/client';

// ===========================================
// API Response Types
// ===========================================

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    hasMore?: boolean;
  };
}

export interface PaginationParams {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

// ===========================================
// Dashboard Types
// ===========================================

export interface DashboardStats {
  totalClients: number;
  activeClients: number;
  pendingTasks: number;
  overdueTasks: number;
  upcomingDueDates: number;
  monthlyCompletionRate: number;
}

export interface DashboardTask {
  id: string;
  title: string;
  clientName: string;
  clientId: string;
  dueDate: Date;
  status: TaskStatus;
  priority: TaskPriority;
  taskType: string;
  daysUntilDue: number;
}

export interface DashboardAlert {
  id: string;
  type: 'overdue' | 'due_soon' | 'notice' | 'high_risk';
  title: string;
  description: string;
  clientId?: string;
  clientName?: string;
  actionUrl: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  createdAt: Date;
}

// ===========================================
// Client Types
// ===========================================

export interface ClientWithStats extends Client {
  _count: {
    complianceTasks: number;
    gstReturns: number;
    notices: number;
  };
  pendingTasks: number;
  upcomingDueDates: number;
}

export interface ClientCreateInput {
  businessName: string;
  tradeName?: string;
  gstin?: string;
  pan: string;
  entityType: string;
  contactPerson: string;
  email: string;
  phone: string;
  address?: string;
  city?: string;
  state: string;
  pincode?: string;
  gstRegistered: boolean;
  gstType?: string;
  filingFrequency?: string;
}

// ===========================================
// GST Reconciliation Types
// ===========================================

export interface PurchaseRecord {
  invoiceNo: string;
  invoiceDate: string;
  supplierGstin: string;
  supplierName?: string;
  taxableValue: number;
  igst: number;
  cgst: number;
  sgst: number;
  totalTax: number;
  totalValue: number;
}

export interface GSTR2BRecord {
  invoiceNo: string;
  invoiceDate: string;
  supplierGstin: string;
  supplierName?: string;
  taxableValue: number;
  igst: number;
  cgst: number;
  sgst: number;
  totalTax: number;
  totalValue: number;
  itcAvailable: number;
  itcType?: string;
}

export interface ReconciliationMatch {
  purchaseRecord: PurchaseRecord;
  gstr2bRecord: GSTR2BRecord;
  matchType: 'exact' | 'partial';
  differences?: {
    field: string;
    purchaseValue: number | string;
    gstr2bValue: number | string;
    difference?: number;
  }[];
}

export interface ReconciliationMismatch {
  purchaseRecord: PurchaseRecord;
  gstr2bRecord: GSTR2BRecord;
  mismatchReasons: string[];
  taxDifference: number;
}

export interface ReconciliationResult {
  summary: {
    totalPurchaseRecords: number;
    totalGstr2bRecords: number;
    matchedCount: number;
    mismatchCount: number;
    missingInGstr2b: number;
    missingInPurchase: number;
    itcAsPerBooks: number;
    itcAsPerGstr2b: number;
    itcDifference: number;
  };
  matched: ReconciliationMatch[];
  mismatched: ReconciliationMismatch[];
  missingFromGstr2b: PurchaseRecord[];
  missingFromPurchase: GSTR2BRecord[];
}

// ===========================================
// AI Notice Summarizer Types
// ===========================================

export interface NoticeSummary {
  title: string;
  department: string;
  noticeType: string;
  referenceNumber?: string;
  assessmentYear?: string;
  issueDate?: string;
  dueDate?: string;
  summary: string;
  keyPoints: string[];
  actionItems: {
    action: string;
    deadline?: string;
    priority: 'low' | 'medium' | 'high' | 'urgent';
  }[];
  riskLevel: RiskLevel;
  disclaimer: string;
}

export interface AIProcessingResult {
  success: boolean;
  summary?: NoticeSummary;
  error?: string;
  tokensUsed: number;
  processingTime: number;
}

// ===========================================
// Subscription & Billing Types
// ===========================================

export interface PlanLimits {
  clientsLimit: number;
  aiCreditsLimit: number;
  storageLimitMb: number;
  membersLimit: number;
}

export interface UsageStats {
  clientsUsed: number;
  clientsLimit: number;
  clientsPercentage: number;
  aiCreditsUsed: number;
  aiCreditsLimit: number;
  aiCreditsPercentage: number;
  storageUsedMb: number;
  storageLimitMb: number;
  storagePercentage: number;
}

export interface SubscriptionWithUsage extends Subscription {
  usage: UsageStats;
  isOverLimit: boolean;
  daysRemaining: number;
}

// ===========================================
// Form Validation Schemas (Zod)
// ===========================================

import { z } from 'zod';

export const clientSchema = z.object({
  businessName: z.string().min(2, 'Business name must be at least 2 characters'),
  tradeName: z.string().optional(),
  gstin: z
    .string()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN format')
    .optional()
    .or(z.literal('')),
  pan: z.string().regex(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, 'Invalid PAN format'),
  entityType: z.enum([
    'INDIVIDUAL',
    'HUF',
    'PARTNERSHIP',
    'LLP',
    'PRIVATE_LIMITED',
    'PUBLIC_LIMITED',
    'OPC',
    'TRUST',
    'SOCIETY',
    'AOP_BOI',
    'GOVERNMENT',
  ]),
  contactPerson: z.string().min(2, 'Contact person name is required'),
  email: z.string().email('Invalid email address'),
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Invalid Indian mobile number'),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().min(2, 'State is required'),
  pincode: z
    .string()
    .regex(/^[1-9][0-9]{5}$/, 'Invalid PIN code')
    .optional()
    .or(z.literal('')),
  gstRegistered: z.boolean(),
  gstType: z.enum(['REGULAR', 'COMPOSITION', 'CASUAL', 'SEZ', 'NON_RESIDENT']).optional(),
  filingFrequency: z.enum(['MONTHLY', 'QUARTERLY', 'ANNUALLY']).optional(),
});

export const firmSchema = z.object({
  name: z.string().min(2, 'Firm name must be at least 2 characters'),
  registrationNo: z.string().optional(),
  gstin: z
    .string()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid GSTIN format')
    .optional()
    .or(z.literal('')),
  pan: z
    .string()
    .regex(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, 'Invalid PAN format')
    .optional()
    .or(z.literal('')),
  email: z.string().email('Invalid email address').optional().or(z.literal('')),
  phone: z
    .string()
    .regex(/^[6-9]\d{9}$/, 'Invalid mobile number')
    .optional()
    .or(z.literal('')),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  pincode: z
    .string()
    .regex(/^[1-9][0-9]{5}$/, 'Invalid PIN code')
    .optional()
    .or(z.literal('')),
});

export type ClientFormData = z.infer<typeof clientSchema>;
export type FirmFormData = z.infer<typeof firmSchema>;
