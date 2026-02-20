// ===========================================
// Import Module - Import Service
// ===========================================
// 4-stage import pipeline: Upload → Validate → Confirm → Complete
// ===========================================

import * as XLSX from 'xlsx';
import { randomUUID } from 'crypto';
import { prisma } from '@/lib/prisma';
import { logger } from '@/infrastructure/logging/logger';
import {
  ImportType,
  ImportJobStatus,
  ImportErrorCodeType,
  ImportErrorCode,
  ClientImportRowSchema,
  ComplianceStatusRowSchema,
  ClientImportRow,
  ComplianceStatusRow,
  ValidationResult,
  ValidatedRow,
  InvalidRow,
  ImportPreview,
  ImportResult,
  CLIENT_IMPORT_COLUMNS,
  COMPLIANCE_UPDATE_COLUMNS,
  IMPORT_LIMITS,
  ImportJobNotFoundError,
  ImportJobInvalidStateError,
} from './import.types';

// Note: Using singleton logger from infrastructure/logging

// ===========================================
// Stage 1: Upload and Initial Parsing
// ===========================================

export interface UploadResult {
  jobId: string;
  correlationId: string;
  status: ImportJobStatus;
  totalRows: number;
  message: string;
}

export async function handleFileUpload(
  file: Buffer,
  fileName: string,
  importType: ImportType,
  firmId: string,
  userId: string
): Promise<UploadResult> {
  const correlationId = randomUUID();
  const logMeta = { correlationId, firmId, userId, importType, fileName };
  
  logger.info(logMeta, 'Starting file upload');
  
  // Validate file size
  const fileSizeMb = file.length / (1024 * 1024);
  if (fileSizeMb > IMPORT_LIMITS.maxFileSizeMb) {
    logger.warn({ ...logMeta, fileSizeMb }, 'File exceeds size limit');
    throw new Error(`File size ${fileSizeMb.toFixed(2)}MB exceeds limit of ${IMPORT_LIMITS.maxFileSizeMb}MB`);
  }
  
  // Parse Excel file
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(file, { type: 'buffer', cellDates: true });
  } catch (error) {
    logger.error({ ...logMeta, error }, 'Failed to parse Excel file');
    throw new Error('Failed to parse file. Please ensure it is a valid Excel or CSV file.');
  }
  
  // Get first sheet
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('No sheets found in the uploaded file');
  }
  
  const sheet = workbook.Sheets[sheetName];
  const rawData = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  
  if (rawData.length === 0) {
    throw new Error('The uploaded file contains no data rows');
  }
  
  if (rawData.length > IMPORT_LIMITS.maxRows) {
    throw new Error(`File contains ${rawData.length} rows, exceeding the limit of ${IMPORT_LIMITS.maxRows}`);
  }
  
  // Create import job record
  const job = await prisma.importJob.create({
    data: {
      id: randomUUID(),
      firmId,
      uploadedById: userId,
      importType,
      originalFileName: fileName,
      fileSize: file.length,
      status: 'UPLOADED',
      totalRows: rawData.length,
      validRows: 0,
      failedRows: 0,
      skippedRows: 0,
      correlationId,
      previewData: rawData as unknown as string, // Store raw data for validation stage
    },
  });
  
  logger.info({ ...logMeta, jobId: job.id, totalRows: rawData.length }, 'File uploaded successfully');
  
  return {
    jobId: job.id,
    correlationId,
    status: 'UPLOADED',
    totalRows: rawData.length,
    message: `File uploaded: ${rawData.length} rows ready for validation`,
  };
}

// ===========================================
// Stage 2: Validation and Preview
// ===========================================

export async function validateAndPreview(
  jobId: string,
  firmId: string
): Promise<ImportPreview> {
  const job = await prisma.importJob.findFirst({
    where: { id: jobId, firmId },
  });
  
  if (!job) {
    throw new ImportJobNotFoundError(jobId);
  }
  
  if (job.status !== 'UPLOADED' && job.status !== 'PREVIEW_READY') {
    throw new ImportJobInvalidStateError(jobId, job.status, 'UPLOADED');
  }
  
  const logMeta = { jobId, firmId, correlationId: job.correlationId };
  logger.info(logMeta, 'Starting validation');
  
  // Mark as validating
  await prisma.importJob.update({
    where: { id: jobId },
    data: { status: 'VALIDATING' },
  });
  
  const rawData = job.previewData as unknown as Record<string, unknown>[];
  
  let validationResult: ValidationResult<ClientImportRow | ComplianceStatusRow>;
  
  if (job.importType === 'CLIENT_BULK_IMPORT') {
    validationResult = await validateClientImport(rawData, firmId);
  } else {
    validationResult = await validateComplianceUpdate(rawData, firmId);
  }
  
  // Store errors in database
  if (validationResult.invalidRows.length > 0) {
    const errorRecords = validationResult.invalidRows.flatMap(row =>
      row.errors.map(err => ({
        id: randomUUID(),
        importJobId: jobId,
        rowNumber: row.rowNumber,
        columnName: err.column,
        errorCode: err.code,
        errorMessage: err.message,
        rawData: row.rawData as unknown as string,
      }))
    );
    
    await prisma.importError.createMany({ data: errorRecords });
  }
  
  // Update job with validation results
  const validData = validationResult.validRows.map(r => r.data);
  await prisma.importJob.update({
    where: { id: jobId },
    data: {
      status: 'PREVIEW_READY',
      validRows: validationResult.validRows.length,
      failedRows: validationResult.invalidRows.length,
      validatedAt: new Date(),
      previewData: validData as unknown as string, // Store validated data for processing
    },
  });
  
  logger.info({
    ...logMeta,
    validRows: validationResult.validRows.length,
    invalidRows: validationResult.invalidRows.length,
  }, 'Validation complete');
  
  return {
    jobId,
    importType: job.importType as ImportType,
    fileName: job.originalFileName,
    totalRows: validationResult.totalRows,
    validCount: validationResult.validRows.length,
    invalidCount: validationResult.invalidRows.length,
    warningCount: validationResult.warnings.length,
    validSample: validationResult.validRows.slice(0, 5).map(r => r.data as Record<string, unknown>),
    invalidRows: validationResult.invalidRows,
    warnings: validationResult.warnings,
    canProceed: validationResult.validRows.length > 0,
  };
}

async function validateClientImport(
  rawData: Record<string, unknown>[],
  firmId: string
): Promise<ValidationResult<ClientImportRow>> {
  // Map columns to expected names
  const columnMapping = mapColumns(rawData[0], CLIENT_IMPORT_COLUMNS.aliases);
  
  // Check required columns
  const warnings: string[] = [];
  for (const required of CLIENT_IMPORT_COLUMNS.required) {
    if (!columnMapping[required]) {
      throw new Error(`Missing required column: ${required}. Expected one of: ${CLIENT_IMPORT_COLUMNS.aliases[required]?.join(', ')}`);
    }
  }
  
  // Get existing GSTINs in the firm
  const existingClients = await prisma.client.findMany({
    where: { firmId, gstin: { not: null } },
    select: { gstin: true },
  });
  const existingGstins = new Set(existingClients.map(c => c.gstin?.toUpperCase()));
  
  // Get firm staff for assignment validation
  const firmStaff = await prisma.firmMember.findMany({
    where: { firmId },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
  const staffMap = new Map<string, string>();
  firmStaff.forEach(m => {
    if (m.user.name) staffMap.set(m.user.name.toLowerCase(), m.userId);
    staffMap.set(m.user.email.toLowerCase(), m.userId);
  });
  
  const validRows: ValidatedRow<ClientImportRow>[] = [];
  const invalidRows: InvalidRow[] = [];
  const seenGstins = new Set<string>();
  
  for (let i = 0; i < rawData.length; i++) {
    const rowNumber = i + 2; // Excel row (1-indexed + header)
    const row = rawData[i];
    const mappedRow = mapRowData(row, columnMapping);
    const errors: InvalidRow['errors'] = [];
    const rowWarnings: string[] = [];
    
    // Parse and validate
    const parsed = ClientImportRowSchema.safeParse(mappedRow);
    
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push({
          column: issue.path[0]?.toString() ?? null,
          code: getErrorCodeFromZod(issue),
          message: issue.message,
        });
      }
    } else {
      const data = parsed.data;
      
      // Check duplicate GSTIN in file
      if (data.gstin && seenGstins.has(data.gstin)) {
        errors.push({
          column: 'gstin',
          code: 'DUPLICATE_GSTIN_IN_FILE',
          message: `GSTIN ${data.gstin} appears multiple times in the file`,
        });
      } else if (data.gstin) {
        seenGstins.add(data.gstin);
      }
      
      // Check duplicate GSTIN in database
      if (data.gstin && existingGstins.has(data.gstin)) {
        errors.push({
          column: 'gstin',
          code: 'DUPLICATE_GSTIN_IN_DB',
          message: `Client with GSTIN ${data.gstin} already exists`,
        });
      }
      
      // Validate staff assignment
      if (data.assignedStaff) {
        const staffId = staffMap.get(data.assignedStaff.toLowerCase());
        if (!staffId) {
          errors.push({
            column: 'assignedStaff',
            code: 'STAFF_NOT_FOUND',
            message: `Staff member "${data.assignedStaff}" not found in your firm`,
          });
        } else {
          // Replace name with userId for processing
          (data as unknown as Record<string, unknown>).assignedStaffId = staffId;
        }
      }
    }
    
    if (errors.length > 0) {
      invalidRows.push({ rowNumber, errors, rawData: row });
    } else if (parsed.success) {
      validRows.push({ rowNumber, data: parsed.data, warnings: rowWarnings });
    }
  }
  
  return {
    totalRows: rawData.length,
    validRows,
    invalidRows,
    warnings,
    columnMapping,
  };
}

async function validateComplianceUpdate(
  rawData: Record<string, unknown>[],
  firmId: string
): Promise<ValidationResult<ComplianceStatusRow>> {
  const columnMapping = mapColumns(rawData[0], COMPLIANCE_UPDATE_COLUMNS.aliases);
  const warnings: string[] = [];
  
  // Check required columns
  for (const required of COMPLIANCE_UPDATE_COLUMNS.required) {
    if (!columnMapping[required]) {
      throw new Error(`Missing required column: ${required}`);
    }
  }
  
  // Get all clients for the firm
  const clients = await prisma.client.findMany({
    where: { firmId },
    select: { id: true, businessName: true, gstin: true },
  });
  
  const clientByName = new Map<string, string>();
  const clientByGstin = new Map<string, string>();
  clients.forEach(c => {
    clientByName.set(c.businessName.toLowerCase(), c.id);
    if (c.gstin) clientByGstin.set(c.gstin.toUpperCase(), c.id);
  });
  
  const validRows: ValidatedRow<ComplianceStatusRow>[] = [];
  const invalidRows: InvalidRow[] = [];
  
  for (let i = 0; i < rawData.length; i++) {
    const rowNumber = i + 2;
    const row = rawData[i];
    const mappedRow = mapRowData(row, columnMapping);
    const errors: InvalidRow['errors'] = [];
    const rowWarnings: string[] = [];
    
    const parsed = ComplianceStatusRowSchema.safeParse(mappedRow);
    
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        errors.push({
          column: issue.path[0]?.toString() ?? null,
          code: getErrorCodeFromZod(issue),
          message: issue.message,
        });
      }
    } else {
      const data = parsed.data;
      
      // Resolve client
      const identifier = data.clientIdentifier.trim();
      let clientId = clientByName.get(identifier.toLowerCase()) 
        || clientByGstin.get(identifier.toUpperCase());
      
      if (!clientId) {
        errors.push({
          column: 'clientIdentifier',
          code: 'CLIENT_NOT_FOUND',
          message: `No client found matching "${identifier}"`,
        });
      } else {
        (data as unknown as Record<string, unknown>).clientId = clientId;
      }
    }
    
    if (errors.length > 0) {
      invalidRows.push({ rowNumber, errors, rawData: row });
    } else if (parsed.success) {
      validRows.push({ rowNumber, data: parsed.data, warnings: rowWarnings });
    }
  }
  
  return {
    totalRows: rawData.length,
    validRows,
    invalidRows,
    warnings,
    columnMapping,
  };
}

// ===========================================
// Stage 3: Confirmation and Processing
// ===========================================

export async function confirmAndProcess(
  jobId: string,
  firmId: string,
  confirmedById: string
): Promise<ImportResult> {
  const job = await prisma.importJob.findFirst({
    where: { id: jobId, firmId },
  });
  
  if (!job) {
    throw new ImportJobNotFoundError(jobId);
  }
  
  if (job.status !== 'PREVIEW_READY') {
    throw new ImportJobInvalidStateError(jobId, job.status, 'PREVIEW_READY');
  }
  
  const logMeta = { jobId, firmId, correlationId: job.correlationId, confirmedById };
  logger.info(logMeta, 'Starting import processing');
  
  // Mark as processing
  await prisma.importJob.update({
    where: { id: jobId },
    data: { status: 'PROCESSING', confirmedAt: new Date() },
  });
  
  const validData = job.previewData as unknown as Array<Record<string, unknown>>;
  
  try {
    let result: ImportResult;
    
    if (job.importType === 'CLIENT_BULK_IMPORT') {
      result = await processClientImport(jobId, firmId, validData as unknown as ClientImportRow[]);
    } else {
      result = await processComplianceUpdate(jobId, firmId, validData as unknown as ComplianceStatusRow[]);
    }
    
    // Update job status
    const finalStatus: ImportJobStatus = 
      result.failureCount === 0 ? 'COMPLETED' :
      result.successCount === 0 ? 'FAILED' : 
      'PARTIALLY_COMPLETED';
    
    await prisma.importJob.update({
      where: { id: jobId },
      data: {
        status: finalStatus,
        completedAt: new Date(),
        failedRows: result.failureCount,
        skippedRows: result.skippedCount,
      },
    });
    
    logger.info({
      ...logMeta,
      status: finalStatus,
      successCount: result.successCount,
      failureCount: result.failureCount,
    }, 'Import processing complete');
    
    return { ...result, status: finalStatus };
    
  } catch (error) {
    logger.error({ ...logMeta, error }, 'Import processing failed');
    
    await prisma.importJob.update({
      where: { id: jobId },
      data: { status: 'FAILED', completedAt: new Date() },
    });
    
    throw error;
  }
}

// ===========================================
// Helper Functions
// ===========================================

// State codes in GSTIN: First 2 digits map to state
const STATE_CODE_MAP: Record<string, string> = {
  '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab',
  '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana',
  '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh',
  '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh',
  '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram',
  '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam',
  '19': 'West Bengal', '20': 'Jharkhand', '21': 'Odisha',
  '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat',
  '25': 'Daman & Diu', '26': 'Dadra & Nagar Haveli', '27': 'Maharashtra',
  '28': 'Andhra Pradesh', '29': 'Karnataka', '30': 'Goa',
  '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu',
  '34': 'Puducherry', '35': 'Andaman & Nicobar', '36': 'Telangana',
  '37': 'Andhra Pradesh (New)', '38': 'Ladakh',
};

function getStateFromGSTIN(gstin: string): string {
  if (!gstin || gstin.length < 2) return 'Other';
  const stateCode = gstin.substring(0, 2);
  return STATE_CODE_MAP[stateCode] || 'Other';
}

function generatePlaceholderPAN(): string {
  // Generate a placeholder PAN in valid format: AAAAA0000A
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const randomChars = Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  const randomNum = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  const lastChar = chars[Math.floor(Math.random() * chars.length)];
  return `${randomChars}${randomNum}${lastChar}`;
}

function mapFilingType(filingType: string | undefined): 'MONTHLY' | 'QUARTERLY' | null {
  if (!filingType) return null;
  const normalized = filingType.toUpperCase().trim();
  if (normalized === 'MONTHLY' || normalized === 'M') return 'MONTHLY';
  if (normalized === 'QUARTERLY' || normalized === 'Q' || normalized === 'QRMP') return 'QUARTERLY';
  return null;
}

function mapGSTStatus(status: string): 'DRAFT' | 'PREPARED' | 'FILED' {
  const normalized = status.toUpperCase().trim();
  if (normalized === 'FILED' || normalized === 'F' || normalized === 'SUBMITTED') return 'FILED';
  if (normalized === 'PREPARED' || normalized === 'P' || normalized === 'READY') return 'PREPARED';
  return 'DRAFT';
}

async function processClientImport(
  jobId: string,
  firmId: string,
  rows: ClientImportRow[]
): Promise<ImportResult> {
  const createdClientIds: string[] = [];
  const errors: Array<{ rowNumber: number; error: string }> = [];
  
  // Process in transaction for atomicity
  await prisma.$transaction(async (tx) => {
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      try {
        // Get state from GSTIN if not provided
        const gstin = row.gstin || null;
        const state = row.state || (gstin ? getStateFromGSTIN(gstin) : 'Other');
        
        const client = await tx.client.create({
          data: {
            id: randomUUID(),
            firmId,
            businessName: row.clientName,
            gstin: gstin,
            pan: row.pan || (gstin ? gstin.substring(2, 12) : generatePlaceholderPAN()),
            entityType: 'PRIVATE_LIMITED', // Default, can be updated later
            contactPerson: row.clientName, // Default to business name
            email: row.contactEmail || `${randomUUID().slice(0, 8)}@placeholder.com`,
            phone: row.contactPhone || '0000000000',
            state: state,
            gstRegistered: !!gstin,
            filingFrequency: mapFilingType(row.filingType),
            status: 'ACTIVE',
          },
        });
        
        // Create assignment if staff specified
        const staffMemberId = (row as unknown as Record<string, unknown>).assignedStaffId as string | undefined;
        if (staffMemberId) {
          // Find firm member by user id
          const firmMember = await tx.firmMember.findFirst({
            where: { firmId, userId: staffMemberId },
          });
          
          if (firmMember) {
            await tx.clientAssignment.create({
              data: {
                id: randomUUID(),
                clientId: client.id,
                firmMemberId: firmMember.id,
              },
            });
          }
        }
        
        createdClientIds.push(client.id);
        
      } catch (err) {
        errors.push({
          rowNumber: i + 2,
          error: err instanceof Error ? err.message : 'Unknown error',
        });
      }
    }
  });
  
  return {
    jobId,
    status: 'PROCESSING',
    totalProcessed: rows.length,
    successCount: createdClientIds.length,
    failureCount: errors.length,
    skippedCount: 0,
    createdClientIds,
    errors,
  };
}

async function processComplianceUpdate(
  jobId: string,
  firmId: string,
  rows: ComplianceStatusRow[]
): Promise<ImportResult> {
  const updatedReturnIds: string[] = [];
  const errors: Array<{ rowNumber: number; error: string }> = [];
  
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const clientId = (row as unknown as Record<string, unknown>).clientId as string;
    
    try {
      // Parse period to get year and month
      const [year, month] = row.period.split('-').map(Number);
      const financialYear = month >= 4 ? `FY${year}-${year + 1}` : `FY${year - 1}-${year}`;
      
      // Find or create the GST return
      const existingReturn = await prisma.gSTReturn.findFirst({
        where: {
          clientId,
          returnType: row.returnType,
          period: row.period,
        },
        include: { client: true },
      });
      
      const returnData = {
        status: mapGSTStatus(row.status),
        filedAt: row.filedDate ? new Date(row.filedDate) : null,
        arn: row.arn || null,
      };
      
      if (existingReturn) {
        await prisma.gSTReturn.update({
          where: { id: existingReturn.id },
          data: returnData,
        });
        updatedReturnIds.push(existingReturn.id);
      } else {
        // Need firmId from client
        const client = await prisma.client.findUnique({
          where: { id: clientId },
          select: { firmId: true },
        });
        
        if (!client) {
          throw new Error(`Client ${clientId} not found`);
        }
        
        // Create new return if it doesn't exist
        const newReturn = await prisma.gSTReturn.create({
          data: {
            id: randomUUID(),
            firmId: client.firmId,
            clientId,
            returnType: row.returnType,
            period: row.period,
            financialYear,
            dueDate: calculateDueDate(row.returnType, row.period),
            ...returnData,
          },
        });
        updatedReturnIds.push(newReturn.id);
      }
      
    } catch (err) {
      errors.push({
        rowNumber: i + 2,
        error: err instanceof Error ? err.message : 'Unknown error',
      });
    }
  }
  
  return {
    jobId,
    status: 'PROCESSING',
    totalProcessed: rows.length,
    successCount: updatedReturnIds.length,
    failureCount: errors.length,
    skippedCount: 0,
    updatedReturnIds,
    errors,
  };
}

// ===========================================
// Job Management
// ===========================================

export async function getImportJob(
  jobId: string,
  firmId: string
) {
  const job = await prisma.importJob.findFirst({
    where: { id: jobId, firmId },
    include: {
      uploadedBy: { select: { id: true, name: true, email: true } },
      errors: true,
    },
  });
  
  if (!job) {
    throw new ImportJobNotFoundError(jobId);
  }
  
  return job;
}

export async function listImportJobs(
  firmId: string,
  options: {
    importType?: ImportType;
    status?: ImportJobStatus;
    limit?: number;
    offset?: number;
  } = {}
) {
  const { importType, status, limit = 20, offset = 0 } = options;
  
  const where: Record<string, unknown> = { firmId };
  if (importType) where.importType = importType;
  if (status) where.status = status;
  
  const [jobs, total] = await Promise.all([
    prisma.importJob.findMany({
      where,
      orderBy: { uploadedAt: 'desc' },
      take: limit,
      skip: offset,
      include: {
        uploadedBy: { select: { id: true, name: true } },
      },
    }),
    prisma.importJob.count({ where }),
  ]);
  
  return { jobs, total };
}

export async function cancelImportJob(
  jobId: string,
  firmId: string
) {
  const job = await prisma.importJob.findFirst({
    where: { id: jobId, firmId },
  });
  
  if (!job) {
    throw new ImportJobNotFoundError(jobId);
  }
  
  if (['COMPLETED', 'PARTIALLY_COMPLETED', 'FAILED', 'CANCELLED'].includes(job.status)) {
    throw new ImportJobInvalidStateError(jobId, job.status, 'cancellable state');
  }
  
  await prisma.importJob.update({
    where: { id: jobId },
    data: { status: 'CANCELLED', completedAt: new Date() },
  });
  
  logger.info({ jobId, firmId }, 'Import job cancelled');
}

export async function downloadErrorReport(
  jobId: string,
  firmId: string
): Promise<Buffer> {
  const job = await prisma.importJob.findFirst({
    where: { id: jobId, firmId },
    include: { errors: true },
  });
  
  if (!job) {
    throw new ImportJobNotFoundError(jobId);
  }
  
  // Build error report data
  const errorData = (job.errors as Array<{
    rowNumber: number;
    columnName: string | null;
    errorCode: string;
    errorMessage: string;
    rawData: unknown;
  }>).map(err => ({
    'Row Number': err.rowNumber,
    'Column': err.columnName || 'N/A',
    'Error Code': err.errorCode,
    'Error Message': err.errorMessage,
    'Raw Data': JSON.stringify(err.rawData),
  }));
  
  // Create Excel file
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(errorData);
  XLSX.utils.book_append_sheet(wb, ws, 'Errors');
  
  return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}

// ===========================================
// Helper Functions
// ===========================================

function mapColumns(
  sampleRow: Record<string, unknown>,
  aliases: Record<string, string[]>
): Record<string, string> {
  const mapping: Record<string, string> = {};
  const columns = Object.keys(sampleRow);
  
  for (const [field, fieldAliases] of Object.entries(aliases)) {
    for (const col of columns) {
      const normalizedCol = col.toLowerCase().trim();
      if (
        normalizedCol === field.toLowerCase() ||
        fieldAliases.some(a => a.toLowerCase() === normalizedCol)
      ) {
        mapping[field] = col;
        break;
      }
    }
  }
  
  return mapping;
}

function mapRowData(
  row: Record<string, unknown>,
  columnMapping: Record<string, string>
): Record<string, unknown> {
  const mapped: Record<string, unknown> = {};
  
  for (const [field, column] of Object.entries(columnMapping)) {
    const value = row[column];
    mapped[field] = typeof value === 'string' ? value.trim() : value;
  }
  
  return mapped;
}

function getErrorCodeFromZod(issue: { code: string; path: (string | number)[] }): ImportErrorCodeType {
  const field = issue.path[0]?.toString();
  
  if (field === 'gstin') return 'INVALID_GSTIN_FORMAT';
  if (field === 'contactEmail') return 'INVALID_EMAIL_FORMAT';
  if (field === 'filingType') return 'INVALID_FILING_TYPE';
  if (field === 'status') return 'INVALID_STATUS';
  if (field === 'returnType') return 'INVALID_RETURN_TYPE';
  if (field === 'period' || field === 'filedDate') return 'INVALID_DATE_FORMAT';
  
  if (issue.code === 'too_small' || issue.code === 'invalid_type') {
    return 'MISSING_REQUIRED_FIELD';
  }
  
  return 'MISSING_REQUIRED_FIELD';
}

function calculateDueDate(returnType: string, period: string): Date {
  const [year, month] = period.split('-').map(Number);
  const periodDate = new Date(year, month - 1, 1);
  
  // Standard due dates (simplified)
  switch (returnType) {
    case 'GSTR1':
      // 11th of next month
      return new Date(year, month, 11);
    case 'GSTR3B':
      // 20th of next month (varies by state/turnover)
      return new Date(year, month, 20);
    case 'GSTR9':
    case 'GSTR9C':
      // 31st December of next financial year
      const fy = month >= 4 ? year + 1 : year;
      return new Date(fy, 11, 31);
    default:
      return new Date(year, month, 20);
  }
}
