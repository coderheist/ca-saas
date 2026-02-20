// ===========================================
// Import Module - Type Definitions
// ===========================================
// Types, schemas, and errors for bulk import system
// ===========================================

import { z } from 'zod';

// ===========================================
// Enums
// ===========================================

export const ImportTypeEnum = {
  CLIENT_BULK_IMPORT: 'CLIENT_BULK_IMPORT',
  COMPLIANCE_STATUS_UPDATE: 'COMPLIANCE_STATUS_UPDATE',
} as const;

export type ImportType = keyof typeof ImportTypeEnum;

export const ImportJobStatusEnum = {
  UPLOADED: 'UPLOADED',
  VALIDATING: 'VALIDATING',
  PREVIEW_READY: 'PREVIEW_READY',
  PROCESSING: 'PROCESSING',
  COMPLETED: 'COMPLETED',
  PARTIALLY_COMPLETED: 'PARTIALLY_COMPLETED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
} as const;

export type ImportJobStatus = keyof typeof ImportJobStatusEnum;

// ===========================================
// Error Codes
// ===========================================

export const ImportErrorCode = {
  // File errors
  INVALID_FILE_TYPE: 'INVALID_FILE_TYPE',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  FILE_EMPTY: 'FILE_EMPTY',
  FILE_PARSE_ERROR: 'FILE_PARSE_ERROR',
  
  // Header errors
  MISSING_REQUIRED_COLUMN: 'MISSING_REQUIRED_COLUMN',
  UNKNOWN_COLUMN: 'UNKNOWN_COLUMN',
  
  // Row validation errors
  EMPTY_ROW: 'EMPTY_ROW',
  MISSING_REQUIRED_FIELD: 'MISSING_REQUIRED_FIELD',
  INVALID_GSTIN_FORMAT: 'INVALID_GSTIN_FORMAT',
  DUPLICATE_GSTIN_IN_FILE: 'DUPLICATE_GSTIN_IN_FILE',
  DUPLICATE_GSTIN_IN_DB: 'DUPLICATE_GSTIN_IN_DB',
  INVALID_FILING_TYPE: 'INVALID_FILING_TYPE',
  INVALID_EMAIL_FORMAT: 'INVALID_EMAIL_FORMAT',
  STAFF_NOT_FOUND: 'STAFF_NOT_FOUND',
  INVALID_DATE_FORMAT: 'INVALID_DATE_FORMAT',
  INVALID_STATUS: 'INVALID_STATUS',
  INVALID_RETURN_TYPE: 'INVALID_RETURN_TYPE',
  CLIENT_NOT_FOUND: 'CLIENT_NOT_FOUND',
  INVALID_STATE_TRANSITION: 'INVALID_STATE_TRANSITION',
  
  // Processing errors
  TRANSACTION_FAILED: 'TRANSACTION_FAILED',
  PARTIAL_FAILURE: 'PARTIAL_FAILURE',
} as const;

export type ImportErrorCodeType = keyof typeof ImportErrorCode;

// ===========================================
// Validation Schemas
// ===========================================

// GSTIN regex: 2-digit state code + 10 PAN chars + 1 entity + 1 Z + 1 checksum
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

// Client import row schema
export const ClientImportRowSchema = z.object({
  clientName: z.string().min(1, 'Client name is required').max(200),
  gstin: z.string()
    .transform(v => v?.toUpperCase().trim())
    .refine(v => !v || GSTIN_REGEX.test(v), { message: 'Invalid GSTIN format' })
    .optional(),
  filingType: z.enum(['MONTHLY', 'QUARTERLY', 'ANNUALLY'])
    .optional()
    .default('MONTHLY'),
  contactEmail: z.string().email('Invalid email format').optional(),
  contactPhone: z.string().max(15).optional(),
  assignedStaff: z.string().optional(), // Will be validated against firm members
  state: z.string().max(50).optional(),
  pan: z.string()
    .transform(v => v?.toUpperCase().trim())
    .optional(),
});

export type ClientImportRow = z.infer<typeof ClientImportRowSchema>;

// Compliance status update row schema
export const ComplianceStatusRowSchema = z.object({
  clientIdentifier: z.string().min(1, 'Client name or GSTIN required'), // Can be name or GSTIN
  period: z.string().regex(/^\d{4}-\d{2}$/, 'Period must be YYYY-MM format'),
  returnType: z.enum(['GSTR1', 'GSTR3B', 'GSTR9', 'GSTR9C']),
  status: z.enum(['DRAFT', 'PREPARED', 'FILED']),
  filedDate: z.string().optional(), // Date string to be parsed
  arn: z.string().optional(),
});

export type ComplianceStatusRow = z.infer<typeof ComplianceStatusRowSchema>;

// ===========================================
// Domain Types
// ===========================================

export interface ImportJob {
  id: string;
  firmId: string;
  uploadedById: string;
  importType: ImportType;
  originalFileName: string;
  fileSize: number;
  status: ImportJobStatus;
  totalRows: number;
  validRows: number;
  failedRows: number;
  skippedRows: number;
  correlationId: string;
  uploadedAt: Date;
  validatedAt: Date | null;
  confirmedAt: Date | null;
  completedAt: Date | null;
}

export interface ImportError {
  id: string;
  importJobId: string;
  rowNumber: number;
  columnName: string | null;
  errorCode: ImportErrorCodeType;
  errorMessage: string;
  rawData: Record<string, unknown> | null;
}

export interface ValidatedRow<T> {
  rowNumber: number;
  data: T;
  warnings: string[];
}

export interface InvalidRow {
  rowNumber: number;
  errors: Array<{
    column: string | null;
    code: ImportErrorCodeType;
    message: string;
  }>;
  rawData: Record<string, unknown>;
}

export interface ValidationResult<T> {
  totalRows: number;
  validRows: ValidatedRow<T>[];
  invalidRows: InvalidRow[];
  warnings: string[];
  columnMapping: Record<string, string>;
}

export interface ImportPreview {
  jobId: string;
  importType: ImportType;
  fileName: string;
  totalRows: number;
  validCount: number;
  invalidCount: number;
  warningCount: number;
  validSample: Array<Record<string, unknown>>; // First 5 valid rows
  invalidRows: InvalidRow[];
  warnings: string[];
  canProceed: boolean;
}

export interface ImportResult {
  jobId: string;
  status: ImportJobStatus;
  totalProcessed: number;
  successCount: number;
  failureCount: number;
  skippedCount: number;
  createdClientIds?: string[];
  updatedReturnIds?: string[];
  errors: Array<{
    rowNumber: number;
    error: string;
  }>;
}

// ===========================================
// Column Mapping Configuration
// ===========================================

export const CLIENT_IMPORT_COLUMNS = {
  required: ['clientName'],
  optional: ['gstin', 'filingType', 'contactEmail', 'contactPhone', 'assignedStaff', 'state', 'pan'],
  aliases: {
    clientName: ['client name', 'name', 'business name', 'company name', 'client_name', 'business_name'],
    gstin: ['gst no', 'gst number', 'gst_no', 'gstin', 'gst'],
    filingType: ['filing type', 'filing_type', 'frequency', 'filing frequency', 'return frequency'],
    contactEmail: ['email', 'contact email', 'email address', 'contact_email', 'mail'],
    contactPhone: ['phone', 'mobile', 'contact phone', 'phone number', 'contact_phone', 'mobile number'],
    assignedStaff: ['assigned staff', 'staff', 'assigned to', 'assignee', 'assigned_staff', 'staff name'],
    state: ['state', 'state name', 'location'],
    pan: ['pan', 'pan no', 'pan number', 'pan_no'],
  } as Record<string, string[]>,
};

export const COMPLIANCE_UPDATE_COLUMNS = {
  required: ['clientIdentifier', 'period', 'returnType', 'status'],
  optional: ['filedDate', 'arn'],
  aliases: {
    clientIdentifier: ['client', 'client name', 'gstin', 'client_name', 'name'],
    period: ['period', 'month', 'return period', 'tax period'],
    returnType: ['return type', 'return_type', 'type', 'gst return', 'return'],
    status: ['status', 'filing status', 'return status'],
    filedDate: ['filed date', 'filed_date', 'filing date', 'date filed'],
    arn: ['arn', 'acknowledgment', 'reference number', 'acknowledgment number'],
  } as Record<string, string[]>,
};

// ===========================================
// Custom Errors
// ===========================================

export class ImportValidationError extends Error {
  constructor(
    public code: ImportErrorCodeType,
    message: string,
    public rowNumber?: number,
    public column?: string
  ) {
    super(message);
    this.name = 'ImportValidationError';
  }
}

export class ImportJobNotFoundError extends Error {
  constructor(jobId: string) {
    super(`Import job not found: ${jobId}`);
    this.name = 'ImportJobNotFoundError';
  }
}

export class ImportJobInvalidStateError extends Error {
  constructor(jobId: string, currentStatus: string, expectedStatus: string) {
    super(`Import job ${jobId} is in ${currentStatus} state, expected ${expectedStatus}`);
    this.name = 'ImportJobInvalidStateError';
  }
}

// ===========================================
// File Limits
// ===========================================

export const IMPORT_LIMITS = {
  maxFileSizeMb: 10,
  maxRows: 1000,
  backgroundProcessingThreshold: 500,
  allowedMimeTypes: [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
    'application/vnd.ms-excel', // .xls
    'text/csv', // .csv
  ],
  allowedExtensions: ['.xlsx', '.xls', '.csv'],
};
