// ===========================================
// Notice Module - Type Definitions
// ===========================================
// Core types for AI Notice Understanding
// ===========================================

import { z } from 'zod';

// ===========================================
// Enums
// ===========================================

export const NoticeTypeEnum = {
  INTIMATION: 'INTIMATION',
  SCRUTINY: 'SCRUTINY',
  ASSESSMENT: 'ASSESSMENT',
  DEMAND: 'DEMAND',
  PENALTY: 'PENALTY',
  RECTIFICATION: 'RECTIFICATION',
  APPEAL: 'APPEAL',
  REFUND: 'REFUND',
  QUERY: 'QUERY',
  SHOW_CAUSE: 'SHOW_CAUSE',
  OTHER: 'OTHER',
} as const;

export type NoticeType = keyof typeof NoticeTypeEnum;

export const DepartmentEnum = {
  INCOME_TAX: 'INCOME_TAX',
  GST: 'GST',
  ROC: 'ROC',
  CUSTOMS: 'CUSTOMS',
  FEMA: 'FEMA',
  OTHER: 'OTHER',
} as const;

export type Department = keyof typeof DepartmentEnum;

export const NoticeSourceEnum = {
  MANUAL_UPLOAD: 'MANUAL_UPLOAD',
  EMAIL_FORWARD: 'EMAIL_FORWARD',
  PORTAL_SYNC: 'PORTAL_SYNC',
} as const;

export type NoticeSource = keyof typeof NoticeSourceEnum;

export const NoticeStatusEnum = {
  RECEIVED: 'RECEIVED',
  UNDER_REVIEW: 'UNDER_REVIEW',
  ACTION_REQUIRED: 'ACTION_REQUIRED',
  RESPONSE_DRAFTED: 'RESPONSE_DRAFTED',
  RESPONSE_SUBMITTED: 'RESPONSE_SUBMITTED',
  CLOSED: 'CLOSED',
  ESCALATED: 'ESCALATED',
} as const;

export type NoticeStatus = keyof typeof NoticeStatusEnum;

export const RiskLevelEnum = {
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
  CRITICAL: 'CRITICAL',
} as const;

export type RiskLevel = keyof typeof RiskLevelEnum;

// ===========================================
// Domain Entity Types
// ===========================================

export interface Notice {
  id: string;
  firmId: string;
  clientId: string;
  title: string;
  noticeType: NoticeType;
  department: Department;
  source: NoticeSource;
  referenceNumber: string | null;
  din: string | null;
  assessmentYear: string | null;
  noticeDate: Date | null;
  receivedDate: Date;
  dueDate: Date | null;
  originalFileUrl: string;
  originalFileName: string;
  extractedText: string | null;
  uploadedById: string;
  status: NoticeStatus;
  responseDate: Date | null;
  responseFileUrl: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface NoticeWithClient extends Notice {
  client: {
    id: string;
    businessName: string;
    gstin: string | null;
    pan: string;
  };
}

export interface NoticeWithAnalysis extends Notice {
  analyses: NoticeAnalysis[];
  client: {
    id: string;
    businessName: string;
    gstin: string | null;
  };
}

// ===========================================
// AI Analysis Types
// ===========================================

export interface NoticeAnalysis {
  id: string;
  noticeId: string;
  summary: string;
  sections: NoticeSection[];
  deadlines: NoticeDeadline[];
  actionChecklist: ActionItem[];
  keyPoints: string[];
  riskLevel: RiskLevel;
  aiModel: string;
  promptVersion: string;
  tokensUsed: number;
  processingTime: number;
  passedGuardrails: boolean;
  guardrailNotes: string | null;
  createdById: string;
  createdAt: Date;
}

export interface NoticeSection {
  title: string;
  content: string;
  importance: 'low' | 'medium' | 'high';
}

export interface NoticeDeadline {
  description: string;
  date: string;  // ISO date string
  type: 'response' | 'payment' | 'document' | 'appearance' | 'other';
  isExtensible: boolean;
}

export interface ActionItem {
  action: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  category: 'document_gathering' | 'response_preparation' | 'payment' | 'consultation' | 'filing' | 'review';
  // NO legal advice - only administrative actions
}

// ===========================================
// Input/Output DTOs
// ===========================================

export const UploadNoticeInputSchema = z.object({
  clientId: z.string().min(1, 'Client ID is required'),
  title: z.string().min(1, 'Title is required').max(500),
  noticeType: z.enum(['INTIMATION', 'SCRUTINY', 'ASSESSMENT', 'DEMAND', 'PENALTY', 'RECTIFICATION', 'APPEAL', 'REFUND', 'QUERY', 'SHOW_CAUSE', 'OTHER']).optional(),
  department: z.enum(['INCOME_TAX', 'GST', 'ROC', 'CUSTOMS', 'FEMA', 'OTHER']).optional(),
  referenceNumber: z.string().max(100).optional(),
  assessmentYear: z.string().max(10).optional(),
  noticeDate: z.string().optional(), // ISO date
  dueDate: z.string().optional(), // ISO date
  notes: z.string().max(2000).optional(),
});

export type UploadNoticeInput = z.infer<typeof UploadNoticeInputSchema>;

export interface UploadNoticeResult {
  noticeId: string;
  fileName: string;
  textExtracted: boolean;
  charCount: number;
}

export interface AnalyzeNoticeResult {
  analysisId: string;
  summary: string;
  sections: NoticeSection[];
  deadlines: NoticeDeadline[];
  actionChecklist: ActionItem[];
  keyPoints: string[];
  riskLevel: RiskLevel;
  tokensUsed: number;
  processingTime: number;
  disclaimer: string;
}

export interface ListNoticesQuery {
  clientId?: string;
  status?: NoticeStatus;
  department?: Department;
  search?: string;
  page?: number;
  limit?: number;
}

export interface ListNoticesResult {
  notices: NoticeWithClient[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

// ===========================================
// AI Processing Types
// ===========================================

export interface AIAnalysisInput {
  noticeId: string;
  extractedText: string;
  noticeType?: NoticeType;
  department?: Department;
}

export interface AIAnalysisOutput {
  summary: string;
  sections: NoticeSection[];
  deadlines: NoticeDeadline[];
  actionChecklist: ActionItem[];
  keyPoints: string[];
  riskLevel: RiskLevel;
  rawResponse: string;  // For audit
}

// ===========================================
// Error Types
// ===========================================

export class NoticeNotFoundError extends Error {
  constructor(noticeId: string) {
    super(`Notice not found: ${noticeId}`);
    this.name = 'NoticeNotFoundError';
  }
}

export class NoticeNotInFirmError extends Error {
  constructor() {
    super('Notice does not belong to this firm');
    this.name = 'NoticeNotInFirmError';
  }
}

export class UnauthorizedNoticeAccessError extends Error {
  constructor() {
    super('You do not have permission to access this notice');
    this.name = 'UnauthorizedNoticeAccessError';
  }
}

export class NoticeTextExtractionError extends Error {
  constructor(reason: string) {
    super(`Failed to extract text from notice: ${reason}`);
    this.name = 'NoticeTextExtractionError';
  }
}

export class AIAnalysisError extends Error {
  constructor(reason: string) {
    super(`AI analysis failed: ${reason}`);
    this.name = 'AIAnalysisError';
  }
}

export class GuardrailViolationError extends Error {
  constructor(reason: string) {
    super(`AI output violated safety guardrails: ${reason}`);
    this.name = 'GuardrailViolationError';
  }
}

// ===========================================
// Constants
// ===========================================

export const NOTICE_DISCLAIMER = `This is an AI-generated summary for informational purposes only. It does not constitute legal, tax, or professional advice. The analysis is meant to help understand the notice content and identify key dates and actions. Please consult a qualified Chartered Accountant or legal professional for specific guidance. Human review is mandatory before taking any action.`;

export const MAX_NOTICE_TEXT_LENGTH = 50000;  // Characters
export const MIN_NOTICE_TEXT_LENGTH = 50;    // Characters
