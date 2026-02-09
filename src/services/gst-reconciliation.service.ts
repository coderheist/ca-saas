// ===========================================
// GST Reconciliation Service
// ===========================================
// Core engine for matching purchase records with GSTR-2B data
// Identifies matches, mismatches, and missing entries
// ===========================================

import { prisma } from '@/lib/prisma';
import type {
  PurchaseRecord,
  GSTR2BRecord,
  ReconciliationResult,
  ReconciliationMatch,
  ReconciliationMismatch,
} from '@/types';
import { ReconciliationStatus } from '@prisma/client';

// Configuration for reconciliation matching
interface ReconciliationConfig {
  amountTolerance: number; // Tolerance for amount differences (default: ₹1)
  dateTolerance: number; // Days tolerance for date matching (default: 0)
  matchByInvoiceNo: boolean;
  matchByGstin: boolean;
  matchByAmount: boolean;
}

const DEFAULT_CONFIG: ReconciliationConfig = {
  amountTolerance: 1.0,
  dateTolerance: 0,
  matchByInvoiceNo: true,
  matchByGstin: true,
  matchByAmount: true,
};

// ===========================================
// Main Reconciliation Engine
// ===========================================

export async function performReconciliation(
  firmId: string,
  clientId: string,
  period: string,
  purchaseRecords: PurchaseRecord[],
  gstr2bRecords: GSTR2BRecord[],
  config: Partial<ReconciliationConfig> = {}
): Promise<ReconciliationResult> {
  const finalConfig = { ...DEFAULT_CONFIG, ...config };

  // Initialize result containers
  const matched: ReconciliationMatch[] = [];
  const mismatched: ReconciliationMismatch[] = [];
  const usedPurchaseIndices = new Set<number>();
  const usedGstr2bIndices = new Set<number>();

  // Normalize records for comparison
  const normalizedPurchase = purchaseRecords.map(normalizeRecord);
  const normalizedGstr2b = gstr2bRecords.map(normalizeRecord);

  // Step 1: Find exact matches (GSTIN + Invoice No + Amount)
  for (let pIdx = 0; pIdx < normalizedPurchase.length; pIdx++) {
    if (usedPurchaseIndices.has(pIdx)) continue;

    const purchase = normalizedPurchase[pIdx];

    for (let gIdx = 0; gIdx < normalizedGstr2b.length; gIdx++) {
      if (usedGstr2bIndices.has(gIdx)) continue;

      const gstr2b = normalizedGstr2b[gIdx];

      const matchResult = compareRecords(
        purchase,
        gstr2b,
        purchaseRecords[pIdx],
        gstr2bRecords[gIdx],
        finalConfig
      );

      if (matchResult.isMatch) {
        if (matchResult.isExactMatch) {
          matched.push({
            purchaseRecord: purchaseRecords[pIdx],
            gstr2bRecord: gstr2bRecords[gIdx],
            matchType: 'exact',
          });
        } else {
          // Partial match with differences
          matched.push({
            purchaseRecord: purchaseRecords[pIdx],
            gstr2bRecord: gstr2bRecords[gIdx],
            matchType: 'partial',
            differences: matchResult.differences,
          });
        }
        usedPurchaseIndices.add(pIdx);
        usedGstr2bIndices.add(gIdx);
        break;
      } else if (matchResult.isPotentialMatch) {
        // Records that match on key fields but have value mismatches
        mismatched.push({
          purchaseRecord: purchaseRecords[pIdx],
          gstr2bRecord: gstr2bRecords[gIdx],
          mismatchReasons: matchResult.mismatchReasons || [],
          taxDifference: matchResult.taxDifference || 0,
        });
        usedPurchaseIndices.add(pIdx);
        usedGstr2bIndices.add(gIdx);
        break;
      }
    }
  }

  // Step 2: Identify missing records
  const missingFromGstr2b: PurchaseRecord[] = purchaseRecords.filter(
    (_, idx) => !usedPurchaseIndices.has(idx)
  );

  const missingFromPurchase: GSTR2BRecord[] = gstr2bRecords.filter(
    (_, idx) => !usedGstr2bIndices.has(idx)
  );

  // Step 3: Calculate summary statistics
  const itcAsPerBooks = purchaseRecords.reduce((sum, r) => sum + r.totalTax, 0);
  const itcAsPerGstr2b = gstr2bRecords.reduce((sum, r) => sum + r.itcAvailable, 0);

  const result: ReconciliationResult = {
    summary: {
      totalPurchaseRecords: purchaseRecords.length,
      totalGstr2bRecords: gstr2bRecords.length,
      matchedCount: matched.length,
      mismatchCount: mismatched.length,
      missingInGstr2b: missingFromGstr2b.length,
      missingInPurchase: missingFromPurchase.length,
      itcAsPerBooks: Math.round(itcAsPerBooks * 100) / 100,
      itcAsPerGstr2b: Math.round(itcAsPerGstr2b * 100) / 100,
      itcDifference: Math.round((itcAsPerBooks - itcAsPerGstr2b) * 100) / 100,
    },
    matched,
    mismatched,
    missingFromGstr2b,
    missingFromPurchase,
  };

  return result;
}

// ===========================================
// Helper Functions
// ===========================================

interface NormalizedRecord {
  invoiceNo: string;
  gstin: string;
  totalTax: number;
  totalValue: number;
  invoiceDate: string;
}

function normalizeRecord(
  record: PurchaseRecord | GSTR2BRecord
): NormalizedRecord {
  return {
    // Normalize invoice number: uppercase, remove spaces, common prefixes
    invoiceNo: normalizeInvoiceNo(record.invoiceNo),
    // GSTIN is already standardized
    gstin: record.supplierGstin.toUpperCase().trim(),
    totalTax: record.totalTax,
    totalValue: record.totalValue,
    invoiceDate: record.invoiceDate,
  };
}

function normalizeInvoiceNo(invoiceNo: string): string {
  return invoiceNo
    .toUpperCase()
    .trim()
    .replace(/\s+/g, '')
    .replace(/^(INV|INVOICE|BILL|TAX)[-_#]?/i, '')
    .replace(/[-_]/g, '');
}

interface CompareResult {
  isMatch: boolean;
  isExactMatch: boolean;
  isPotentialMatch: boolean;
  differences?: {
    field: string;
    purchaseValue: number | string;
    gstr2bValue: number | string;
    difference?: number;
  }[];
  mismatchReasons?: string[];
  taxDifference?: number;
}

function compareRecords(
  normalizedPurchase: NormalizedRecord,
  normalizedGstr2b: NormalizedRecord,
  originalPurchase: PurchaseRecord,
  originalGstr2b: GSTR2BRecord,
  config: ReconciliationConfig
): CompareResult {
  const differences: CompareResult['differences'] = [];
  const mismatchReasons: string[] = [];

  // Check GSTIN match (mandatory)
  if (
    config.matchByGstin &&
    normalizedPurchase.gstin !== normalizedGstr2b.gstin
  ) {
    return { isMatch: false, isExactMatch: false, isPotentialMatch: false };
  }

  // Check invoice number match
  const invoiceMatch =
    !config.matchByInvoiceNo ||
    normalizedPurchase.invoiceNo === normalizedGstr2b.invoiceNo;

  if (!invoiceMatch) {
    // Check for fuzzy invoice match (could be typo)
    const similarity = calculateSimilarity(
      normalizedPurchase.invoiceNo,
      normalizedGstr2b.invoiceNo
    );
    if (similarity < 0.8) {
      return { isMatch: false, isExactMatch: false, isPotentialMatch: false };
    }
    differences.push({
      field: 'invoiceNo',
      purchaseValue: originalPurchase.invoiceNo,
      gstr2bValue: originalGstr2b.invoiceNo,
    });
  }

  // Check amount match (with tolerance)
  const taxDiff = Math.abs(
    normalizedPurchase.totalTax - normalizedGstr2b.totalTax
  );
  const valueDiff = Math.abs(
    normalizedPurchase.totalValue - normalizedGstr2b.totalValue
  );

  const taxWithinTolerance = taxDiff <= config.amountTolerance;
  const valueWithinTolerance = valueDiff <= config.amountTolerance * 10; // Higher tolerance for total value

  if (!taxWithinTolerance) {
    differences.push({
      field: 'totalTax',
      purchaseValue: originalPurchase.totalTax,
      gstr2bValue: originalGstr2b.totalTax,
      difference: taxDiff,
    });
    mismatchReasons.push(
      `Tax difference: ₹${taxDiff.toFixed(2)} (Books: ₹${originalPurchase.totalTax}, GSTR-2B: ₹${originalGstr2b.totalTax})`
    );
  }

  if (!valueWithinTolerance) {
    differences.push({
      field: 'totalValue',
      purchaseValue: originalPurchase.totalValue,
      gstr2bValue: originalGstr2b.totalValue,
      difference: valueDiff,
    });
    mismatchReasons.push(
      `Value difference: ₹${valueDiff.toFixed(2)}`
    );
  }

  // Determine match type
  const isExactMatch = differences.length === 0;
  const isPartialMatch = differences.length > 0 && taxWithinTolerance;
  const isPotentialMatch =
    invoiceMatch && !taxWithinTolerance && taxDiff <= config.amountTolerance * 100;

  return {
    isMatch: isExactMatch || isPartialMatch,
    isExactMatch,
    isPotentialMatch,
    differences: differences.length > 0 ? differences : undefined,
    mismatchReasons: mismatchReasons.length > 0 ? mismatchReasons : undefined,
    taxDifference: taxDiff,
  };
}

// Simple string similarity (Levenshtein-based)
function calculateSimilarity(str1: string, str2: string): number {
  if (str1 === str2) return 1;
  if (str1.length === 0 || str2.length === 0) return 0;

  const matrix: number[][] = [];

  for (let i = 0; i <= str1.length; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= str2.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= str1.length; i++) {
    for (let j = 1; j <= str2.length; j++) {
      const cost = str1[i - 1] === str2[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }

  const maxLen = Math.max(str1.length, str2.length);
  return 1 - matrix[str1.length][str2.length] / maxLen;
}

// ===========================================
// Database Operations
// ===========================================

export async function saveReconciliation(
  firmId: string,
  clientId: string,
  period: string,
  financialYear: string,
  result: ReconciliationResult,
  sourceFiles?: { purchaseDataUrl?: string; gstr2bDataUrl?: string }
) {
  const existingRecon = await prisma.gSTReconciliation.findUnique({
    where: {
      clientId_period: {
        clientId,
        period,
      },
    },
  });

  const data = {
    firmId,
    clientId,
    period,
    financialYear,
    status: ReconciliationStatus.COMPLETED,
    totalPurchaseRecords: result.summary.totalPurchaseRecords,
    totalGstr2bRecords: result.summary.totalGstr2bRecords,
    matchedCount: result.summary.matchedCount,
    mismatchCount: result.summary.mismatchCount,
    missingInGstr2b: result.summary.missingInGstr2b,
    missingInPurchase: result.summary.missingInPurchase,
    itcAsPerBooks: result.summary.itcAsPerBooks,
    itcAsPerGstr2b: result.summary.itcAsPerGstr2b,
    itcDifference: result.summary.itcDifference,
    matchedItems: JSON.parse(JSON.stringify(result.matched)),
    mismatchedItems: JSON.parse(JSON.stringify(result.mismatched)),
    missingFromGstr2b: JSON.parse(JSON.stringify(result.missingFromGstr2b)),
    missingFromPurchase: JSON.parse(JSON.stringify(result.missingFromPurchase)),
    purchaseDataUrl: sourceFiles?.purchaseDataUrl,
    gstr2bDataUrl: sourceFiles?.gstr2bDataUrl,
    processedAt: new Date(),
  };

  if (existingRecon) {
    return prisma.gSTReconciliation.update({
      where: { id: existingRecon.id },
      data,
    });
  }

  return prisma.gSTReconciliation.create({ data });
}

export async function getReconciliation(
  firmId: string,
  clientId: string,
  period: string
) {
  return prisma.gSTReconciliation.findFirst({
    where: {
      firmId,
      clientId,
      period,
    },
  });
}

export async function getClientReconciliations(
  firmId: string,
  clientId: string,
  limit = 12
) {
  return prisma.gSTReconciliation.findMany({
    where: {
      firmId,
      clientId,
    },
    orderBy: {
      period: 'desc',
    },
    take: limit,
  });
}

// Type for reconciliation records
type GSTReconciliationRecord = Awaited<ReturnType<typeof getClientReconciliations>>[number];

export type { GSTReconciliationRecord };
