// ===========================================
// XLSX Parser for GST Reconciliation
// ===========================================
// Parses Excel files containing purchase register
// or GSTR-2B data into normalized invoice format
// ===========================================

import * as XLSX from 'xlsx';
import {
  RawInvoiceData,
  NormalizedInvoice,
  ReconciliationError,
  ReconciliationErrorCodes,
} from '@/domain/reconciliation/reconciliation.types';
import { normalizeGstin, normalizeInvoiceNumber } from '@/domain/reconciliation/tolerance.rules';
import { logger } from '@/infrastructure/logging/logger';

// ===========================================
// FILE TYPE
// ===========================================

/**
 * Supported file types for upload
 */
export type FileType = 'csv' | 'xlsx';

// ===========================================
// COLUMN MAPPING
// ===========================================

/**
 * Common column name variations for each field
 * Case-insensitive matching
 */
const COLUMN_MAPPINGS: Record<string, string[]> = {
  gstin: ['gstin', 'gst_no', 'gstno', 'gst number', 'vendor gstin', 'supplier gstin', 'gstin/uin', 'gstin of supplier'],
  vendorName: ['vendor_name', 'vendorname', 'vendor', 'supplier', 'supplier_name', 'party name', 'name', 'trade/legal name'],
  invoiceNumber: ['invoice_no', 'invoiceno', 'invoice_number', 'inv_no', 'invno', 'bill_no', 'billno', 'document_no', 'doc_no', 'invoice/advance receipt number'],
  invoiceDate: ['invoice_date', 'invoicedate', 'inv_date', 'invdate', 'bill_date', 'billdate', 'document_date', 'doc_date', 'date'],
  taxableValue: ['taxable_value', 'taxablevalue', 'taxable_amount', 'taxableamount', 'base_amount', 'value', 'amount', 'taxable value (₹)'],
  igst: ['igst', 'igst_amount', 'integrated_tax', 'igstamount', 'integrated tax (₹)'],
  cgst: ['cgst', 'cgst_amount', 'central_tax', 'cgstamount', 'central tax (₹)'],
  sgst: ['sgst', 'sgst_amount', 'state_tax', 'sgstamount', 'utgst', 'state/ut tax (₹)'],
  totalTax: ['total_tax', 'totaltax', 'gst_amount', 'gstamount', 'tax_amount', 'taxamount', 'total_gst', 'total tax'],
};

/**
 * Find matching column name in headers
 */
function findColumn(headers: string[], fieldName: string): string | null {
  const mappings = COLUMN_MAPPINGS[fieldName];
  if (!mappings) return null;
  
  for (const header of headers) {
    const normalizedHeader = header.toLowerCase().trim().replace(/[^a-z0-9₹()]/g, ' ').replace(/\s+/g, ' ');
    
    for (const mapping of mappings) {
      const normalizedMapping = mapping.toLowerCase().replace(/[^a-z0-9₹()]/g, ' ').replace(/\s+/g, ' ');
      if (normalizedHeader === normalizedMapping || normalizedHeader.includes(normalizedMapping)) {
        return header;
      }
    }
  }
  
  return null;
}

// ===========================================
// PARSING FUNCTIONS
// ===========================================

/**
 * Parse Excel workbook from buffer
 */
export function parseXLSXBuffer(
  buffer: Buffer,
  correlationId: string
): NormalizedInvoice[] {
  try {
    const workbook = XLSX.read(buffer, { 
      type: 'buffer',
      cellDates: true,
      cellNF: true,
    });
    
    // Use first sheet
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      throw new ReconciliationError(
        'Excel file has no sheets',
        ReconciliationErrorCodes.FILE_PARSE_ERROR
      );
    }
    
    const sheet = workbook.Sheets[sheetName];
    
    // Convert to JSON
    const rawData = XLSX.utils.sheet_to_json<RawInvoiceData>(sheet, {
      defval: '',
      raw: false,
    });
    
    logger.info({
      module: 'reconciliation',
      action: 'XLSX_PARSED',
      correlationId,
      sheetName,
      rowCount: rawData.length,
    }, 'XLSX file parsed successfully');
    
    return normalizeInvoices(rawData, correlationId);
  } catch (error) {
    if (error instanceof ReconciliationError) {
      throw error;
    }
    
    logger.error({
      module: 'reconciliation',
      action: 'XLSX_PARSE_ERROR',
      correlationId,
      error: error instanceof Error ? error.message : 'Unknown error',
    }, 'Failed to parse XLSX file');
    
    throw new ReconciliationError(
      'Failed to parse Excel file. Please check file format.',
      ReconciliationErrorCodes.FILE_PARSE_ERROR
    );
  }
}

/**
 * Normalize raw invoice data into standard format
 */
export function normalizeInvoices(
  rawData: RawInvoiceData[],
  correlationId: string
): NormalizedInvoice[] {
  if (rawData.length === 0) {
    return [];
  }
  
  // Skip header-like rows and find actual data
  let startIndex = 0;
  for (let i = 0; i < Math.min(5, rawData.length); i++) {
    const row = rawData[i];
    const values = Object.values(row).filter(v => v !== '');
    // Check if row looks like a header or instruction row
    const hasGstinLike = Object.values(row).some(v => 
      String(v).match(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/)
    );
    if (hasGstinLike) {
      startIndex = i;
      break;
    }
  }
  
  // Detect column mapping from first data row
  const headers = Object.keys(rawData[0]);
  const columnMap = {
    gstin: findColumn(headers, 'gstin'),
    vendorName: findColumn(headers, 'vendorName'),
    invoiceNumber: findColumn(headers, 'invoiceNumber'),
    invoiceDate: findColumn(headers, 'invoiceDate'),
    taxableValue: findColumn(headers, 'taxableValue'),
    igst: findColumn(headers, 'igst'),
    cgst: findColumn(headers, 'cgst'),
    sgst: findColumn(headers, 'sgst'),
    totalTax: findColumn(headers, 'totalTax'),
  };
  
  logger.info({
    module: 'reconciliation',
    action: 'XLSX_COLUMN_MAPPING_DETECTED',
    correlationId,
    mapping: columnMap,
    startIndex,
  }, 'XLSX column mapping detected');
  
  // Validate required columns
  if (!columnMap.gstin || !columnMap.invoiceNumber) {
    throw new ReconciliationError(
      'Required columns not found. File must contain GSTIN and Invoice Number columns.',
      ReconciliationErrorCodes.FILE_PARSE_ERROR
    );
  }
  
  const normalized: NormalizedInvoice[] = [];
  const errors: string[] = [];
  
  for (let i = startIndex; i < rawData.length; i++) {
    const row = rawData[i];
    const rowNumber = i + 2; // +2 for header row and 1-based index
    
    try {
      const invoice = normalizeRow(row, columnMap, rowNumber);
      if (invoice) {
        normalized.push(invoice);
      }
    } catch (error) {
      errors.push(`Row ${rowNumber}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
  
  if (errors.length > 0 && errors.length > rawData.length * 0.5) {
    throw new ReconciliationError(
      `Too many parsing errors (${errors.length}/${rawData.length}). Please check file format.`,
      ReconciliationErrorCodes.FILE_PARSE_ERROR
    );
  }
  
  logger.info({
    module: 'reconciliation',
    action: 'XLSX_INVOICES_NORMALIZED',
    correlationId,
    total: rawData.length,
    normalized: normalized.length,
    errors: errors.length,
  }, 'XLSX invoices normalized');
  
  return normalized;
}

/**
 * Normalize a single row
 */
function normalizeRow(
  row: RawInvoiceData,
  columnMap: Record<string, string | null>,
  rowNumber: number
): NormalizedInvoice | null {
  // Get GSTIN
  const rawGstin = columnMap.gstin ? getValue(row, columnMap.gstin) : null;
  if (!rawGstin || String(rawGstin).trim() === '') {
    return null;
  }
  
  const gstinStr = String(rawGstin).trim();
  // Validate GSTIN format
  if (!gstinStr.match(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/)) {
    return null; // Skip rows with invalid GSTIN
  }
  const gstin = normalizeGstin(gstinStr);
  
  // Get invoice number
  const rawInvoiceNumber = columnMap.invoiceNumber ? getValue(row, columnMap.invoiceNumber) : null;
  if (!rawInvoiceNumber || String(rawInvoiceNumber).trim() === '') {
    return null;
  }
  const invoiceNumber = normalizeInvoiceNumber(String(rawInvoiceNumber));
  
  // Get vendor name
  const vendorName = columnMap.vendorName ? String(getValue(row, columnMap.vendorName) || '') : null;
  
  // Get invoice date
  const rawDate = columnMap.invoiceDate ? getValue(row, columnMap.invoiceDate) : null;
  const invoiceDate = parseDate(rawDate) || new Date();
  
  // Get amounts
  const taxableValue = parseAmount(columnMap.taxableValue ? getValue(row, columnMap.taxableValue) : 0);
  const igst = parseAmount(columnMap.igst ? getValue(row, columnMap.igst) : 0);
  const cgst = parseAmount(columnMap.cgst ? getValue(row, columnMap.cgst) : 0);
  const sgst = parseAmount(columnMap.sgst ? getValue(row, columnMap.sgst) : 0);
  
  // Calculate total tax
  let totalTax = parseAmount(columnMap.totalTax ? getValue(row, columnMap.totalTax) : 0);
  if (totalTax === 0) {
    totalTax = igst + cgst + sgst;
  }
  
  return {
    gstin,
    vendorName: vendorName || null,
    invoiceNumber,
    invoiceDate,
    taxableValue,
    igst,
    cgst,
    sgst,
    totalTax,
    rowNumber,
    rawData: { ...row },
  };
}

/**
 * Get value from row using column name
 */
function getValue(row: RawInvoiceData, column: string): unknown {
  return row[column];
}

/**
 * Parse amount string to number
 */
function parseAmount(value: unknown): number {
  if (value === null || value === undefined || value === '') {
    return 0;
  }
  
  if (typeof value === 'number') {
    return isNaN(value) ? 0 : value;
  }
  
  const cleaned = String(value)
    .replace(/[₹,\s]/g, '')
    .replace(/\(([^)]+)\)/, '-$1');
  
  const parsed = parseFloat(cleaned);
  return isNaN(parsed) ? 0 : parsed;
}

/**
 * Parse date from Excel
 */
function parseDate(value: unknown): Date | null {
  if (!value) return null;
  
  if (value instanceof Date) {
    return value;
  }
  
  // Excel serial date
  if (typeof value === 'number') {
    // Excel dates are days since 1900-01-01 (with a bug for 1900-02-29)
    const excelEpoch = new Date(1899, 11, 30);
    const date = new Date(excelEpoch.getTime() + value * 24 * 60 * 60 * 1000);
    return isNaN(date.getTime()) ? null : date;
  }
  
  const dateStr = String(value).trim();
  
  // Try common date formats
  const formats = [
    /^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/,
    /^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/,
    /^(\d{1,2})[-\/]([A-Za-z]{3})[-\/](\d{4})$/,
  ];
  
  for (const format of formats) {
    const match = dateStr.match(format);
    if (match) {
      if (format === formats[0]) {
        const [, day, month, year] = match;
        return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
      } else if (format === formats[1]) {
        const [, year, month, day] = match;
        return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
      } else if (format === formats[2]) {
        const [, day, monthStr, year] = match;
        const months: Record<string, number> = {
          jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
          jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
        };
        const month = months[monthStr.toLowerCase()];
        if (month !== undefined) {
          return new Date(parseInt(year), month, parseInt(day));
        }
      }
    }
  }
  
  const parsed = new Date(dateStr);
  return isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Auto-detect file type and parse
 */
export function parseFileBuffer(
  buffer: Buffer,
  filename: string,
  correlationId: string
): NormalizedInvoice[] {
  const ext = filename.toLowerCase().split('.').pop();
  
  if (ext === 'csv') {
    // Import CSV parser dynamically to avoid circular deps
    const { parseCSVBuffer } = require('./csv.parser');
    return parseCSVBuffer(buffer, correlationId);
  } else if (ext === 'xlsx' || ext === 'xls') {
    return parseXLSXBuffer(buffer, correlationId);
  } else {
    throw new ReconciliationError(
      `Unsupported file type: ${ext}. Please upload CSV or Excel file.`,
      ReconciliationErrorCodes.FILE_PARSE_ERROR
    );
  }
}
