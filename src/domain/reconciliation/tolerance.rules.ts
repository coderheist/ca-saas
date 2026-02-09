// ===========================================
// Tolerance Rules for GST Reconciliation
// ===========================================
// Defines the tolerance thresholds for matching invoices
// All rules are deterministic - no AI/ML involved
// ===========================================

import type { ReconciliationInvoice } from './reconciliation.types';

// ===========================================
// TOLERANCE CONFIGURATION
// ===========================================

export interface ToleranceConfig {
  // Percentage tolerance for amount matching (default 1%)
  percentTolerance: number;
  // Absolute tolerance in rupees (for small amounts)
  absoluteTolerance: number;
  // Minimum amount to apply percentage tolerance
  minAmountForPercentage: number;
}

export const DEFAULT_TOLERANCE: ToleranceConfig = {
  percentTolerance: 1, // 1%
  absoluteTolerance: 1, // ₹1
  minAmountForPercentage: 100, // Apply % only above ₹100
};

// ===========================================
// TOLERANCE RULES
// ===========================================

/**
 * Check if two amounts are within tolerance
 * 
 * Logic:
 * 1. For amounts below minAmountForPercentage, use absolute tolerance
 * 2. For larger amounts, use percentage tolerance
 * 3. Returns true if difference is within acceptable range
 */
export function isWithinTolerance(
  amount1: number,
  amount2: number,
  config: ToleranceConfig = DEFAULT_TOLERANCE
): boolean {
  const diff = Math.abs(amount1 - amount2);
  const maxAmount = Math.max(Math.abs(amount1), Math.abs(amount2));
  
  // For small amounts, use absolute tolerance
  if (maxAmount < config.minAmountForPercentage) {
    return diff <= config.absoluteTolerance;
  }
  
  // For larger amounts, use percentage tolerance
  const percentDiff = (diff / maxAmount) * 100;
  return percentDiff <= config.percentTolerance;
}

/**
 * Calculate the percentage difference between two amounts
 */
export function calculateDiffPercent(amount1: number, amount2: number): number {
  const maxAmount = Math.max(Math.abs(amount1), Math.abs(amount2));
  if (maxAmount === 0) return 0;
  
  const diff = Math.abs(amount1 - amount2);
  return Number(((diff / maxAmount) * 100).toFixed(2));
}

/**
 * Check if taxable values match within tolerance
 */
export function taxableValuesMatch(
  booksInvoice: ReconciliationInvoice,
  gstr2bInvoice: ReconciliationInvoice,
  config: ToleranceConfig = DEFAULT_TOLERANCE
): boolean {
  return isWithinTolerance(
    booksInvoice.taxableValue,
    gstr2bInvoice.taxableValue,
    config
  );
}

/**
 * Check if total tax amounts match within tolerance
 */
export function taxAmountsMatch(
  booksInvoice: ReconciliationInvoice,
  gstr2bInvoice: ReconciliationInvoice,
  config: ToleranceConfig = DEFAULT_TOLERANCE
): boolean {
  return isWithinTolerance(
    booksInvoice.totalTax,
    gstr2bInvoice.totalTax,
    config
  );
}

/**
 * Full invoice amount match check
 * Both taxable value AND total tax must match
 */
export function invoiceAmountsMatch(
  booksInvoice: ReconciliationInvoice,
  gstr2bInvoice: ReconciliationInvoice,
  config: ToleranceConfig = DEFAULT_TOLERANCE
): boolean {
  return (
    taxableValuesMatch(booksInvoice, gstr2bInvoice, config) &&
    taxAmountsMatch(booksInvoice, gstr2bInvoice, config)
  );
}

/**
 * Convert tolerance percent to config
 */
export function createToleranceConfig(percentTolerance: number): ToleranceConfig {
  return {
    ...DEFAULT_TOLERANCE,
    percentTolerance: Math.max(0, Math.min(10, percentTolerance)), // Clamp 0-10%
  };
}

// ===========================================
// INVOICE NUMBER NORMALIZATION
// ===========================================

/**
 * Normalize invoice number for matching
 * 
 * Rules:
 * 1. Convert to uppercase
 * 2. Remove all spaces
 * 3. Remove special characters except alphanumeric and hyphen
 * 4. Remove leading zeros in numeric parts
 * 5. Handle common variations (INV, INVOICE, etc.)
 */
export function normalizeInvoiceNumber(invoiceNumber: string): string {
  if (!invoiceNumber) return '';
  
  let normalized = invoiceNumber
    .toUpperCase()
    .trim()
    // Remove common prefixes
    .replace(/^(INV|INVOICE|BILL|TAX\s*INVOICE)[:\-\s#]*/i, '')
    // Remove all spaces
    .replace(/\s+/g, '')
    // Keep only alphanumeric, hyphen, and forward slash
    .replace(/[^A-Z0-9\-\/]/g, '');
  
  // Remove leading zeros from pure numeric invoice numbers
  if (/^\d+$/.test(normalized)) {
    normalized = normalized.replace(/^0+/, '') || '0';
  }
  
  return normalized;
}

/**
 * Normalize GSTIN for matching
 */
export function normalizeGstin(gstin: string): string {
  if (!gstin) return '';
  return gstin.toUpperCase().replace(/\s+/g, '');
}

/**
 * Create a match key from GSTIN and invoice number
 */
export function createMatchKey(gstin: string, invoiceNumber: string): string {
  const normalizedGstin = normalizeGstin(gstin);
  const normalizedInvoiceNumber = normalizeInvoiceNumber(invoiceNumber);
  return `${normalizedGstin}_${normalizedInvoiceNumber}`;
}

// ===========================================
// DATE HANDLING
// ===========================================

/**
 * Check if invoice dates are within acceptable range
 * Allows for off-by-one month due to invoice date vs booking date
 */
export function datesWithinRange(
  date1: Date,
  date2: Date,
  maxDaysDiff: number = 31
): boolean {
  const diffMs = Math.abs(date1.getTime() - date2.getTime());
  const diffDays = diffMs / (1000 * 60 * 60 * 24);
  return diffDays <= maxDaysDiff;
}
