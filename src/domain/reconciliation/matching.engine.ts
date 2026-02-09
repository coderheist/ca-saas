// ===========================================
// GST Reconciliation Matching Engine
// ===========================================
// Core deterministic matching logic for reconciling
// purchase register with GSTR-2B data
// ===========================================

import {
  ReconciliationInvoice,
  ReconciliationBucket,
  MatchResult,
  InvoiceSource,
} from './reconciliation.types';
import {
  ToleranceConfig,
  DEFAULT_TOLERANCE,
  createMatchKey,
  invoiceAmountsMatch,
  calculateDiffPercent,
} from './tolerance.rules';
import { logger } from '@/infrastructure/logging/logger';

// ===========================================
// TYPES
// ===========================================

export interface MatchingEngineInput {
  booksInvoices: ReconciliationInvoice[];
  gstr2bInvoices: ReconciliationInvoice[];
  toleranceConfig?: ToleranceConfig;
}

export interface MatchingEngineOutput {
  results: MatchResult[];
  summary: {
    totalBooks: number;
    totalGstr2b: number;
    matched: number;
    missingIn2b: number;
    missingInBooks: number;
    amountMismatch: number;
    booksItcTotal: number;
    gstr2bItcTotal: number;
  };
}

// ===========================================
// MATCHING ENGINE
// ===========================================

/**
 * Main matching function
 * 
 * Algorithm:
 * 1. Index all invoices by match key (GSTIN + normalized invoice number)
 * 2. For each books invoice, find matching 2B invoice
 * 3. If found, check amount tolerance
 * 4. Categorize into buckets
 * 5. Find 2B invoices with no books match
 * 
 * This is a deterministic, O(n) algorithm with no AI involved
 */
export function matchInvoices(input: MatchingEngineInput): MatchingEngineOutput {
  const { 
    booksInvoices, 
    gstr2bInvoices, 
    toleranceConfig = DEFAULT_TOLERANCE 
  } = input;
  
  const correlationId = `match_${Date.now()}`;
  
  logger.info({
    module: 'reconciliation',
    action: 'MATCHING_STARTED',
    correlationId,
    booksCount: booksInvoices.length,
    gstr2bCount: gstr2bInvoices.length,
  }, 'Matching engine started');
  
  const results: MatchResult[] = [];
  
  // Step 1: Build index of GSTR-2B invoices by match key
  const gstr2bIndex = new Map<string, ReconciliationInvoice>();
  const gstr2bUsed = new Set<string>(); // Track which 2B invoices have been matched
  
  for (const invoice of gstr2bInvoices) {
    const key = createMatchKey(invoice.gstin, invoice.invoiceNumber);
    
    // Handle duplicate keys - keep first occurrence, log warning
    if (gstr2bIndex.has(key)) {
      logger.warn({
        module: 'reconciliation',
        action: 'DUPLICATE_2B_KEY',
        correlationId,
        matchKey: key,
        invoiceId: invoice.id,
      }, 'Duplicate GSTR-2B key found');
      continue;
    }
    
    gstr2bIndex.set(key, invoice);
  }
  
  // Step 2: Match each books invoice against GSTR-2B
  for (const booksInvoice of booksInvoices) {
    const matchKey = createMatchKey(booksInvoice.gstin, booksInvoice.invoiceNumber);
    const gstr2bInvoice = gstr2bIndex.get(matchKey);
    
    if (!gstr2bInvoice) {
      // MISSING_IN_2B: Books invoice not found in GSTR-2B
      results.push({
        matchKey,
        bucket: ReconciliationBucket.MISSING_IN_2B,
        booksInvoice,
        gstr2bInvoice: null,
        taxableDiff: null,
        taxDiff: null,
        diffPercent: null,
      });
      continue;
    }
    
    // Mark 2B invoice as used
    gstr2bUsed.add(gstr2bInvoice.id);
    
    // Step 3: Check amount tolerance
    if (invoiceAmountsMatch(booksInvoice, gstr2bInvoice, toleranceConfig)) {
      // MATCHED: Perfect match within tolerance
      results.push({
        matchKey,
        bucket: ReconciliationBucket.MATCHED,
        booksInvoice,
        gstr2bInvoice,
        taxableDiff: booksInvoice.taxableValue - gstr2bInvoice.taxableValue,
        taxDiff: booksInvoice.totalTax - gstr2bInvoice.totalTax,
        diffPercent: calculateDiffPercent(booksInvoice.totalTax, gstr2bInvoice.totalTax),
      });
    } else {
      // AMOUNT_MISMATCH: Found but amounts don't match
      const taxableDiff = booksInvoice.taxableValue - gstr2bInvoice.taxableValue;
      const taxDiff = booksInvoice.totalTax - gstr2bInvoice.totalTax;
      
      results.push({
        matchKey,
        bucket: ReconciliationBucket.AMOUNT_MISMATCH,
        booksInvoice,
        gstr2bInvoice,
        taxableDiff,
        taxDiff,
        diffPercent: calculateDiffPercent(booksInvoice.totalTax, gstr2bInvoice.totalTax),
      });
    }
  }
  
  // Step 4: Find GSTR-2B invoices with no books match
  for (const gstr2bInvoice of gstr2bInvoices) {
    if (!gstr2bUsed.has(gstr2bInvoice.id)) {
      const matchKey = createMatchKey(gstr2bInvoice.gstin, gstr2bInvoice.invoiceNumber);
      
      results.push({
        matchKey,
        bucket: ReconciliationBucket.MISSING_IN_BOOKS,
        booksInvoice: null,
        gstr2bInvoice,
        taxableDiff: null,
        taxDiff: null,
        diffPercent: null,
      });
    }
  }
  
  // Calculate summary
  const summary = calculateSummary(results, booksInvoices, gstr2bInvoices);
  
  logger.info({
    module: 'reconciliation',
    action: 'MATCHING_COMPLETED',
    correlationId,
    ...summary,
  }, 'Matching engine completed');
  
  return { results, summary };
}

/**
 * Calculate summary statistics from match results
 */
function calculateSummary(
  results: MatchResult[],
  booksInvoices: ReconciliationInvoice[],
  gstr2bInvoices: ReconciliationInvoice[]
): MatchingEngineOutput['summary'] {
  const matched = results.filter(r => r.bucket === ReconciliationBucket.MATCHED).length;
  const missingIn2b = results.filter(r => r.bucket === ReconciliationBucket.MISSING_IN_2B).length;
  const missingInBooks = results.filter(r => r.bucket === ReconciliationBucket.MISSING_IN_BOOKS).length;
  const amountMismatch = results.filter(r => r.bucket === ReconciliationBucket.AMOUNT_MISMATCH).length;
  
  const booksItcTotal = booksInvoices.reduce((sum, inv) => sum + inv.totalTax, 0);
  const gstr2bItcTotal = gstr2bInvoices.reduce((sum, inv) => sum + inv.totalTax, 0);
  
  return {
    totalBooks: booksInvoices.length,
    totalGstr2b: gstr2bInvoices.length,
    matched,
    missingIn2b,
    missingInBooks,
    amountMismatch,
    booksItcTotal: Number(booksItcTotal.toFixed(2)),
    gstr2bItcTotal: Number(gstr2bItcTotal.toFixed(2)),
  };
}

/**
 * Validate invoices before matching
 * Returns list of validation errors
 */
export function validateInvoicesForMatching(
  invoices: ReconciliationInvoice[],
  source: InvoiceSource
): string[] {
  const errors: string[] = [];
  
  for (let i = 0; i < invoices.length; i++) {
    const invoice = invoices[i];
    const prefix = `${source} Row ${invoice.rowNumber ?? i + 1}`;
    
    if (!invoice.gstin) {
      errors.push(`${prefix}: Missing GSTIN`);
    }
    
    if (!invoice.invoiceNumber) {
      errors.push(`${prefix}: Missing invoice number`);
    }
    
    if (invoice.taxableValue < 0) {
      errors.push(`${prefix}: Negative taxable value`);
    }
    
    if (invoice.totalTax < 0) {
      errors.push(`${prefix}: Negative tax amount`);
    }
  }
  
  return errors;
}
