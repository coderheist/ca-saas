// ===========================================
// Bucketizer Service for GST Reconciliation
// ===========================================
// Organizes match results into actionable buckets
// and calculates ITC impact for each bucket
// ===========================================

import {
  ReconciliationBucket,
  MatchResult,
  ReconciliationResultWithInvoices,
} from './reconciliation.types';

// ===========================================
// BUCKET DESCRIPTIONS
// ===========================================

export interface BucketInfo {
  bucket: ReconciliationBucket;
  label: string;
  description: string;
  itcStatus: 'safe' | 'risky' | 'review' | 'missed';
  actionRequired: string;
  color: 'green' | 'red' | 'yellow' | 'orange';
}

export const BUCKET_INFO: Record<ReconciliationBucket, BucketInfo> = {
  [ReconciliationBucket.MATCHED]: {
    bucket: ReconciliationBucket.MATCHED,
    label: 'Matched',
    description: 'Invoice found in both purchase register and GSTR-2B with matching amounts',
    itcStatus: 'safe',
    actionRequired: 'No action required. ITC can be claimed safely.',
    color: 'green',
  },
  [ReconciliationBucket.MISSING_IN_2B]: {
    bucket: ReconciliationBucket.MISSING_IN_2B,
    label: 'Missing in GSTR-2B',
    description: 'Invoice exists in purchase register but not found in GSTR-2B',
    itcStatus: 'risky',
    actionRequired: 'Contact vendor to ensure GST return is filed. ITC claim is risky until reflected in 2B.',
    color: 'red',
  },
  [ReconciliationBucket.MISSING_IN_BOOKS]: {
    bucket: ReconciliationBucket.MISSING_IN_BOOKS,
    label: 'Missing in Books',
    description: 'Invoice exists in GSTR-2B but not found in purchase register',
    itcStatus: 'missed',
    actionRequired: 'Verify if purchase was recorded. Potential ITC being missed or fraudulent invoice.',
    color: 'orange',
  },
  [ReconciliationBucket.AMOUNT_MISMATCH]: {
    bucket: ReconciliationBucket.AMOUNT_MISMATCH,
    label: 'Amount Mismatch',
    description: 'Invoice found in both sources but amounts differ beyond tolerance',
    itcStatus: 'review',
    actionRequired: 'Review and reconcile amounts. May need to contact vendor for correction.',
    color: 'yellow',
  },
};

// ===========================================
// BUCKET STATISTICS
// ===========================================

export interface BucketStats {
  bucket: ReconciliationBucket;
  count: number;
  totalTaxableValue: number;
  totalTaxAmount: number;
  percentage: number;
}

export interface BucketizedResults {
  buckets: Record<ReconciliationBucket, MatchResult[]>;
  stats: BucketStats[];
  totalResults: number;
  itcSummary: {
    safeItc: number;
    riskyItc: number;
    reviewItc: number;
    missedItc: number;
  };
}

// ===========================================
// BUCKETIZER FUNCTIONS
// ===========================================

/**
 * Organize match results into buckets
 */
export function bucketizeResults(results: MatchResult[]): BucketizedResults {
  const buckets: Record<ReconciliationBucket, MatchResult[]> = {
    [ReconciliationBucket.MATCHED]: [],
    [ReconciliationBucket.MISSING_IN_2B]: [],
    [ReconciliationBucket.MISSING_IN_BOOKS]: [],
    [ReconciliationBucket.AMOUNT_MISMATCH]: [],
  };
  
  // Sort results into buckets
  for (const result of results) {
    buckets[result.bucket].push(result);
  }
  
  // Calculate stats for each bucket
  const stats: BucketStats[] = Object.values(ReconciliationBucket).map(bucket => 
    calculateBucketStats(bucket, buckets[bucket], results.length)
  );
  
  // Calculate ITC summary
  const itcSummary = calculateItcSummary(buckets);
  
  return {
    buckets,
    stats,
    totalResults: results.length,
    itcSummary,
  };
}

/**
 * Calculate statistics for a single bucket
 */
function calculateBucketStats(
  bucket: ReconciliationBucket,
  results: MatchResult[],
  totalResults: number
): BucketStats {
  let totalTaxableValue = 0;
  let totalTaxAmount = 0;
  
  for (const result of results) {
    // Use books invoice for MISSING_IN_2B and MATCHED/MISMATCH
    // Use gstr2b invoice for MISSING_IN_BOOKS
    const invoice = result.booksInvoice || result.gstr2bInvoice;
    if (invoice) {
      totalTaxableValue += invoice.taxableValue;
      totalTaxAmount += invoice.totalTax;
    }
  }
  
  return {
    bucket,
    count: results.length,
    totalTaxableValue: Number(totalTaxableValue.toFixed(2)),
    totalTaxAmount: Number(totalTaxAmount.toFixed(2)),
    percentage: totalResults > 0 ? Number(((results.length / totalResults) * 100).toFixed(2)) : 0,
  };
}

/**
 * Calculate ITC impact summary
 */
function calculateItcSummary(buckets: Record<ReconciliationBucket, MatchResult[]>): BucketizedResults['itcSummary'] {
  const sumTax = (results: MatchResult[], useBooks: boolean) => {
    return results.reduce((sum, r) => {
      const invoice = useBooks ? r.booksInvoice : r.gstr2bInvoice;
      return sum + (invoice?.totalTax || 0);
    }, 0);
  };
  
  return {
    // MATCHED: Safe to claim from both sources
    safeItc: Number(sumTax(buckets[ReconciliationBucket.MATCHED], true).toFixed(2)),
    // MISSING_IN_2B: Risky - in books but not 2B
    riskyItc: Number(sumTax(buckets[ReconciliationBucket.MISSING_IN_2B], true).toFixed(2)),
    // AMOUNT_MISMATCH: Need review
    reviewItc: Number(sumTax(buckets[ReconciliationBucket.AMOUNT_MISMATCH], true).toFixed(2)),
    // MISSING_IN_BOOKS: ITC being missed (in 2B but not claimed)
    missedItc: Number(sumTax(buckets[ReconciliationBucket.MISSING_IN_BOOKS], false).toFixed(2)),
  };
}

/**
 * Get bucket info by bucket type
 */
export function getBucketInfo(bucket: ReconciliationBucket): BucketInfo {
  return BUCKET_INFO[bucket];
}

/**
 * Sort results by priority (most urgent first)
 */
export function sortResultsByPriority(results: MatchResult[]): MatchResult[] {
  const priorityOrder: Record<ReconciliationBucket, number> = {
    [ReconciliationBucket.MISSING_IN_2B]: 1,    // Most urgent - risky ITC
    [ReconciliationBucket.AMOUNT_MISMATCH]: 2,  // Needs review
    [ReconciliationBucket.MISSING_IN_BOOKS]: 3, // Potential issue
    [ReconciliationBucket.MATCHED]: 4,          // No action needed
  };
  
  return [...results].sort((a, b) => {
    const priorityDiff = priorityOrder[a.bucket] - priorityOrder[b.bucket];
    if (priorityDiff !== 0) return priorityDiff;
    
    // Within same bucket, sort by tax amount (higher first)
    const aTax = a.booksInvoice?.totalTax || a.gstr2bInvoice?.totalTax || 0;
    const bTax = b.booksInvoice?.totalTax || b.gstr2bInvoice?.totalTax || 0;
    return bTax - aTax;
  });
}

/**
 * Filter results by bucket
 */
export function filterResultsByBucket(
  results: MatchResult[],
  bucket: ReconciliationBucket
): MatchResult[] {
  return results.filter(r => r.bucket === bucket);
}

/**
 * Get action items summary for a reconciliation run
 */
export interface ActionItem {
  priority: 'high' | 'medium' | 'low';
  title: string;
  description: string;
  count: number;
  totalAmount: number;
}

export function getActionItems(bucketizedResults: BucketizedResults): ActionItem[] {
  const items: ActionItem[] = [];
  
  const missingIn2bStats = bucketizedResults.stats.find(
    s => s.bucket === ReconciliationBucket.MISSING_IN_2B
  );
  
  if (missingIn2bStats && missingIn2bStats.count > 0) {
    items.push({
      priority: 'high',
      title: 'Contact vendors for missing invoices',
      description: `${missingIn2bStats.count} invoice(s) worth ₹${missingIn2bStats.totalTaxAmount.toLocaleString('en-IN')} ITC not reflected in GSTR-2B`,
      count: missingIn2bStats.count,
      totalAmount: missingIn2bStats.totalTaxAmount,
    });
  }
  
  const mismatchStats = bucketizedResults.stats.find(
    s => s.bucket === ReconciliationBucket.AMOUNT_MISMATCH
  );
  
  if (mismatchStats && mismatchStats.count > 0) {
    items.push({
      priority: 'medium',
      title: 'Review amount mismatches',
      description: `${mismatchStats.count} invoice(s) have amount differences that need reconciliation`,
      count: mismatchStats.count,
      totalAmount: mismatchStats.totalTaxAmount,
    });
  }
  
  const missingInBooksStats = bucketizedResults.stats.find(
    s => s.bucket === ReconciliationBucket.MISSING_IN_BOOKS
  );
  
  if (missingInBooksStats && missingInBooksStats.count > 0) {
    items.push({
      priority: 'low',
      title: 'Verify unrecorded purchases',
      description: `${missingInBooksStats.count} invoice(s) in GSTR-2B not found in purchase register - potential ITC of ₹${missingInBooksStats.totalTaxAmount.toLocaleString('en-IN')}`,
      count: missingInBooksStats.count,
      totalAmount: missingInBooksStats.totalTaxAmount,
    });
  }
  
  return items;
}
