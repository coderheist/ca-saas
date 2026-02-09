// ===========================================
// GST Reconciliation Domain Types
// ===========================================
// Core types for the reconciliation engine
// These types are framework-agnostic and represent
// the domain model for GST reconciliation
// ===========================================

import { z } from 'zod';

// ===========================================
// ENUMS
// ===========================================

export const ReconciliationRunStatus = {
  CREATED: 'CREATED',
  BOOKS_UPLOADED: 'BOOKS_UPLOADED',
  GSTR2B_UPLOADED: 'GSTR2B_UPLOADED',
  READY: 'READY',
  PROCESSING: 'PROCESSING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
} as const;

export type ReconciliationRunStatus = typeof ReconciliationRunStatus[keyof typeof ReconciliationRunStatus];

export const InvoiceSource = {
  BOOKS: 'BOOKS',
  GSTR_2B: 'GSTR_2B',
} as const;

export type InvoiceSource = typeof InvoiceSource[keyof typeof InvoiceSource];

export const ReconciliationBucket = {
  MATCHED: 'MATCHED',
  MISSING_IN_2B: 'MISSING_IN_2B',
  MISSING_IN_BOOKS: 'MISSING_IN_BOOKS',
  AMOUNT_MISMATCH: 'AMOUNT_MISMATCH',
} as const;

export type ReconciliationBucket = typeof ReconciliationBucket[keyof typeof ReconciliationBucket];

// ===========================================
// ZOD SCHEMAS FOR VALIDATION
// ===========================================

// GSTIN validation (15 characters)
export const gstinSchema = z.string().regex(
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
  'Invalid GSTIN format'
);

// Invoice number - flexible but required
export const invoiceNumberSchema = z.string().min(1).max(50);

// Period validation (YYYY-MM)
export const periodSchema = z.string().regex(
  /^\d{4}-(0[1-9]|1[0-2])$/,
  'Period must be in YYYY-MM format'
);

// Amount schema
export const amountSchema = z.number().nonnegative();

// ===========================================
// DOMAIN INTERFACES
// ===========================================

/**
 * Raw invoice data from uploaded files
 * Used during parsing before normalization
 */
export interface RawInvoiceData {
  gstin?: string;
  vendorName?: string;
  invoiceNumber?: string;
  invoiceNo?: string;
  invNo?: string;
  invoiceDate?: string | Date;
  invDate?: string | Date;
  taxableValue?: number | string;
  taxableAmount?: number | string;
  igst?: number | string;
  cgst?: number | string;
  sgst?: number | string;
  totalTax?: number | string;
  gstAmount?: number | string;
  [key: string]: unknown; // Allow additional fields
}

/**
 * Normalized invoice ready for reconciliation
 */
export interface NormalizedInvoice {
  id?: string; // Optional - set when loaded from DB
  gstin: string;
  vendorName: string | null;
  invoiceNumber: string;
  invoiceDate: Date;
  taxableValue: number;
  igst: number;
  cgst: number;
  sgst: number;
  totalTax: number;
  rowNumber: number | null;
  rawData: Record<string, unknown> | null;
}

/**
 * Stored invoice in database
 */
export interface ReconciliationInvoice {
  id: string;
  runId: string;
  source: InvoiceSource;
  gstin: string;
  vendorName: string | null;
  invoiceNumber: string;
  invoiceDate: Date;
  taxableValue: number;
  igst: number;
  cgst: number;
  sgst: number;
  totalTax: number;
  rowNumber: number | null;
  rawData: Record<string, unknown> | null;
  createdAt: Date;
}

/**
 * Match key for invoice comparison
 * GSTIN + normalized invoice number
 */
export interface InvoiceMatchKey {
  gstin: string;
  normalizedInvoiceNumber: string;
}

/**
 * Result of matching two invoices
 */
export interface MatchResult {
  matchKey: string;
  bucket: ReconciliationBucket;
  booksInvoice: ReconciliationInvoice | null;
  gstr2bInvoice: ReconciliationInvoice | null;
  taxableDiff: number | null;
  taxDiff: number | null;
  diffPercent: number | null;
}

/**
 * Reconciliation run summary
 */
export interface ReconciliationSummary {
  runId: string;
  clientId: string;
  period: string;
  status: ReconciliationRunStatus;
  totalBooksInvoices: number;
  totalGstr2bInvoices: number;
  matchedCount: number;
  missingIn2bCount: number;
  missingInBooksCount: number;
  amountMismatchCount: number;
  booksItcAmount: number | null;
  gstr2bItcAmount: number | null;
  itcDifference: number | null;
  executedAt: Date | null;
}

/**
 * Full reconciliation run with client info
 */
export interface ReconciliationRun {
  id: string;
  firmId: string;
  clientId: string;
  period: string;
  status: ReconciliationRunStatus;
  booksFileUrl: string | null;
  booksFileName: string | null;
  gstr2bFileUrl: string | null;
  gstr2bFileName: string | null;
  totalBooksInvoices: number;
  totalGstr2bInvoices: number;
  matchedCount: number;
  missingIn2bCount: number;
  missingInBooksCount: number;
  amountMismatchCount: number;
  booksItcAmount: number | null;
  gstr2bItcAmount: number | null;
  itcDifference: number | null;
  tolerancePercent: number;
  createdBy: string;
  executedBy: string | null;
  executedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  client?: {
    id: string;
    businessName: string;
    gstin: string | null;
  };
}

/**
 * Reconciliation result with linked invoices
 */
export interface ReconciliationResultWithInvoices {
  id: string;
  runId: string;
  bucket: ReconciliationBucket;
  booksInvoice: ReconciliationInvoice | null;
  gstr2bInvoice: ReconciliationInvoice | null;
  taxableDiff: number | null;
  taxDiff: number | null;
  diffPercent: number | null;
  matchKey: string | null;
  notes: string | null;
}

// ===========================================
// API REQUEST/RESPONSE TYPES
// ===========================================

/**
 * Create reconciliation run request
 */
export const createRunRequestSchema = z.object({
  clientId: z.string().cuid(),
  period: periodSchema,
  tolerancePercent: z.number().min(0).max(10).default(1),
});

export type CreateRunRequest = z.infer<typeof createRunRequestSchema>;

/**
 * Upload file request
 */
export const uploadFileRequestSchema = z.object({
  runId: z.string().cuid(),
  fileType: z.enum(['books', 'gstr2b']),
});

export type UploadFileRequest = z.infer<typeof uploadFileRequestSchema>;

/**
 * Execute reconciliation request
 */
export const executeRequestSchema = z.object({
  runId: z.string().cuid(),
});

export type ExecuteRequest = z.infer<typeof executeRequestSchema>;

/**
 * Get results request
 */
export const getResultsRequestSchema = z.object({
  runId: z.string().cuid(),
  bucket: z.nativeEnum(ReconciliationBucket).optional(),
  page: z.number().int().positive().default(1),
  limit: z.number().int().positive().max(100).default(50),
});

export type GetResultsRequest = z.infer<typeof getResultsRequestSchema>;

/**
 * Reconciliation run response
 */
export interface ReconciliationRunResponse {
  run: ReconciliationRun;
}

/**
 * Execute response
 */
export interface ExecuteResponse {
  runId: string;
  status: ReconciliationRunStatus;
  summary: {
    matched: number;
    missingIn2b: number;
    missingInBooks: number;
    amountMismatch: number;
    booksItcAmount: number | null;
    gstr2bItcAmount: number | null;
    itcDifference: number | null;
  };
}

/**
 * Results response with pagination
 */
export interface ResultsResponse {
  runId: string;
  summary: ReconciliationSummary;
  results: ReconciliationResultWithInvoices[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    hasMore: boolean;
  };
}

// ===========================================
// ERROR TYPES
// ===========================================

export class ReconciliationError extends Error {
  constructor(
    message: string,
    public code: string,
    public statusCode: number = 400
  ) {
    super(message);
    this.name = 'ReconciliationError';
  }
}

export const ReconciliationErrorCodes = {
  RUN_NOT_FOUND: 'RUN_NOT_FOUND',
  INVALID_STATUS: 'INVALID_STATUS',
  INVALID_STATE: 'INVALID_STATE',
  FILE_PARSE_ERROR: 'FILE_PARSE_ERROR',
  INVALID_FILE_FORMAT: 'INVALID_FILE_FORMAT',
  DUPLICATE_RUN: 'DUPLICATE_RUN',
  UNAUTHORIZED: 'UNAUTHORIZED',
  CLIENT_NOT_FOUND: 'CLIENT_NOT_FOUND',
  MISSING_FILES: 'MISSING_FILES',
  EXECUTION_FAILED: 'EXECUTION_FAILED',
} as const;
