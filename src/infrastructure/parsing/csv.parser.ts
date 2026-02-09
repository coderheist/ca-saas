// ===========================================
// CSV Parser for GST Reconciliation
// ===========================================
// Parses CSV files containing purchase register
// or GSTR-2B data into normalized invoice format
// ===========================================

import Papa from 'papaparse';
import {
  RawInvoiceData,
  NormalizedInvoice,
  ReconciliationError,
  ReconciliationErrorCodes,
} from '@/domain/reconciliation/reconciliation.types';
import { normalizeGstin, normalizeInvoiceNumber } from '@/domain/reconciliation/tolerance.rules';
import { logger } from '@/infrastructure/logging/logger';

// ===========================================
// COLUMN MAPPING
// ===========================================

/**
 * Common column name variations for each field
 * Case-insensitive matching
 */
const COLUMN_MAPPINGS: Record<string, string[]> = {
  gstin: ['gstin', 'gst_no', 'gstno', 'gst number', 'vendor gstin', 'supplier gstin', 'gstin/uin'],
  vendorName: ['vendor_name', 'vendorname', 'vendor', 'supplier', 'supplier_name', 'party name', 'name'],
  invoiceNumber: ['invoice_no', 'invoiceno', 'invoice_number', 'inv_no', 'invno', 'bill_no', 'billno', 'document_no', 'doc_no'],
  invoiceDate: ['invoice_date', 'invoicedate', 'inv_date', 'invdate', 'bill_date', 'billdate', 'document_date', 'doc_date', 'date'],
  taxableValue: ['taxable_value', 'taxablevalue', 'taxable_amount', 'taxableamount', 'base_amount', 'value', 'amount'],
  igst: ['igst', 'igst_amount', 'integrated_tax', 'igstamount'],
  cgst: ['cgst', 'cgst_amount', 'central_tax', 'cgstamount'],
  sgst: ['sgst', 'sgst_amount', 'state_tax', 'sgstamount', 'utgst'],
  totalTax: ['total_tax', 'totaltax', 'gst_amount', 'gstamount', 'tax_amount', 'taxamount', 'total_gst'],
};

/**
 * Find matching column name in headers
 */
function findColumn(headers: string[], fieldName: string): string | null {
  const mappings = COLUMN_MAPPINGS[fieldName];
  if (!mappings) return null;
  
  const normalizedHeaders = headers.map(h => h.toLowerCase().trim().replace(/[^a-z0-9]/g, '_'));
  
  for (const mapping of mappings) {
    const normalizedMapping = mapping.toLowerCase().replace(/[^a-z0-9]/g, '_');
    const index = normalizedHeaders.indexOf(normalizedMapping);
    if (index !== -1) {
      return headers[index];
    }
  }
  
  return null;
}

// ===========================================
// PARSING FUNCTIONS
// ===========================================

/**
 * Parse CSV content into raw invoice data
 */
export function parseCSVContent(
  content: string,
  correlationId: string
): NormalizedInvoice[] {
  try {
    const result = Papa.parse<RawInvoiceData>(content, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (header) => header.trim(),
      transform: (value) => value.trim(),
    });
    
    if (result.errors.length > 0) {
      logger.warn({
        module: 'reconciliation',
        action: 'CSV_PARSE_WARNINGS',
        correlationId,
        errors: result.errors.slice(0, 5), // Log first 5 errors
      }, 'CSV parsing had warnings');
    }
    
    const records = result.data;
    
    logger.info({
      module: 'reconciliation',
      action: 'CSV_PARSED',
      correlationId,
      rowCount: records.length,
    }, 'CSV file parsed successfully');
    
    return normalizeInvoices(records, correlationId);
  } catch (error) {
    logger.error({
      module: 'reconciliation',
      action: 'CSV_PARSE_ERROR',
      correlationId,
      error: error instanceof Error ? error.message : 'Unknown error',
    }, 'Failed to parse CSV file');
    
    throw new ReconciliationError(
      'Failed to parse CSV file. Please check file format.',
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
  
  // Detect column mapping from first row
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
    action: 'COLUMN_MAPPING_DETECTED',
    correlationId,
    mapping: columnMap,
  }, 'Column mapping detected');
  
  // Validate required columns
  if (!columnMap.gstin || !columnMap.invoiceNumber) {
    throw new ReconciliationError(
      'Required columns not found. File must contain GSTIN and Invoice Number columns.',
      ReconciliationErrorCodes.FILE_PARSE_ERROR
    );
  }
  
  const normalized: NormalizedInvoice[] = [];
  const errors: string[] = [];
  
  for (let i = 0; i < rawData.length; i++) {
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
    // More than 50% errors - likely wrong file format
    throw new ReconciliationError(
      `Too many parsing errors (${errors.length}/${rawData.length}). Please check file format.`,
      ReconciliationErrorCodes.FILE_PARSE_ERROR
    );
  }
  
  logger.info({
    module: 'reconciliation',
    action: 'INVOICES_NORMALIZED',
    correlationId,
    total: rawData.length,
    normalized: normalized.length,
    errors: errors.length,
  }, 'Invoices normalized');
  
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
  if (!rawGstin) {
    return null; // Skip rows without GSTIN
  }
  const gstin = normalizeGstin(String(rawGstin));
  
  // Get invoice number
  const rawInvoiceNumber = columnMap.invoiceNumber ? getValue(row, columnMap.invoiceNumber) : null;
  if (!rawInvoiceNumber) {
    return null; // Skip rows without invoice number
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
    .replace(/[₹,\s]/g, '')  // Remove currency symbols, commas, spaces
    .replace(/\(([^)]+)\)/, '-$1'); // Convert (100) to -100
  
  const parsed = parseFloat(cleaned);
  return isNaN(parsed) ? 0 : parsed;
}

/**
 * Parse date string to Date object
 */
function parseDate(value: unknown): Date | null {
  if (!value) return null;
  
  if (value instanceof Date) {
    return value;
  }
  
  const dateStr = String(value).trim();
  
  // Try common date formats
  const formats = [
    // DD-MM-YYYY, DD/MM/YYYY
    /^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/,
    // YYYY-MM-DD
    /^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/,
    // DD-MMM-YYYY (e.g., 01-Jan-2024)
    /^(\d{1,2})[-\/]([A-Za-z]{3})[-\/](\d{4})$/,
  ];
  
  for (const format of formats) {
    const match = dateStr.match(format);
    if (match) {
      if (format === formats[0]) {
        // DD-MM-YYYY
        const [, day, month, year] = match;
        return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
      } else if (format === formats[1]) {
        // YYYY-MM-DD
        const [, year, month, day] = match;
        return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
      } else if (format === formats[2]) {
        // DD-MMM-YYYY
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
  
  // Fallback to native parsing
  const parsed = new Date(dateStr);
  return isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Parse CSV buffer to normalized invoices
 */
export function parseCSVBuffer(
  buffer: Buffer,
  correlationId: string
): NormalizedInvoice[] {
  const content = buffer.toString('utf-8');
  return parseCSVContent(content, correlationId);
}
