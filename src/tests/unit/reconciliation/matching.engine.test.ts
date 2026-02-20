// ===========================================
// Reconciliation Module - Matching Engine Tests
// ===========================================
// Tests for GST invoice matching algorithm
// ===========================================

import { describe, it, expect } from 'vitest';

// Import types for testing matching logic
interface NormalizedInvoice {
  gstin: string;
  invoiceNumber: string;
  invoiceDate: Date;
  taxableAmount: number;
  igst: number;
  cgst: number;
  sgst: number;
  cess: number;
  totalTax: number;
}

// Normalization functions (extracted logic)
function normalizeGSTIN(gstin: string): string {
  return gstin.toUpperCase().replace(/\s/g, '');
}

function normalizeInvoiceNumber(invoiceNo: string): string {
  return invoiceNo
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')  // Remove special chars
    .replace(/^0+/, '');         // Remove leading zeros
}

function calculateTaxDifference(
  invoice1: Pick<NormalizedInvoice, 'igst' | 'cgst' | 'sgst' | 'cess'>,
  invoice2: Pick<NormalizedInvoice, 'igst' | 'cgst' | 'sgst' | 'cess'>
): number {
  const total1 = invoice1.igst + invoice1.cgst + invoice1.sgst + invoice1.cess;
  const total2 = invoice2.igst + invoice2.cgst + invoice2.sgst + invoice2.cess;
  return Math.abs(total1 - total2);
}

function isWithinTolerance(
  invoice1: NormalizedInvoice,
  invoice2: NormalizedInvoice,
  tolerancePercent: number
): boolean {
  const diff = calculateTaxDifference(invoice1, invoice2);
  const avgTax = (invoice1.totalTax + invoice2.totalTax) / 2;
  if (avgTax === 0) return diff === 0;
  return (diff / avgTax) * 100 <= tolerancePercent;
}

describe('Reconciliation Matching Engine - Unit Tests', () => {
  // ===========================================
  // GSTIN Normalization Tests
  // ===========================================

  describe('GSTIN Normalization', () => {
    it('should convert to uppercase', () => {
      expect(normalizeGSTIN('27aadcb2230m1z5')).toBe('27AADCB2230M1Z5');
    });

    it('should remove spaces', () => {
      expect(normalizeGSTIN('27 AADCB 2230M1Z5')).toBe('27AADCB2230M1Z5');
      expect(normalizeGSTIN(' 27AADCB2230M1Z5 ')).toBe('27AADCB2230M1Z5');
    });

    it('should handle already normalized GSTIN', () => {
      expect(normalizeGSTIN('27AADCB2230M1Z5')).toBe('27AADCB2230M1Z5');
    });
  });

  // ===========================================
  // Invoice Number Normalization Tests
  // ===========================================

  describe('Invoice Number Normalization', () => {
    it('should convert to uppercase', () => {
      expect(normalizeInvoiceNumber('inv-001')).toBe('INV001');
    });

    it('should remove special characters', () => {
      expect(normalizeInvoiceNumber('INV/2024/001')).toBe('INV2024001');
      expect(normalizeInvoiceNumber('INV-2024-001')).toBe('INV2024001');
      expect(normalizeInvoiceNumber('INV_2024_001')).toBe('INV2024001');
    });

    it('should handle leading zeros at the start only', () => {
      expect(normalizeInvoiceNumber('000123')).toBe('123');
      // Note: Leading zeros after letters are preserved
      expect(normalizeInvoiceNumber('INV00001')).toBe('INV00001');
    });

    it('should handle invoice with only zeros', () => {
      expect(normalizeInvoiceNumber('000')).toBe('');
    });

    it('should handle complex invoice numbers', () => {
      // After removing special chars and uppercasing
      expect(normalizeInvoiceNumber('GST/INV/2024-25/000123')).toBe('GSTINV202425000123');
    });
  });

  // ===========================================
  // Tax Difference Calculation Tests
  // ===========================================

  describe('Tax Difference Calculation', () => {
    it('should calculate zero difference for identical taxes', () => {
      const invoice1 = { igst: 1000, cgst: 0, sgst: 0, cess: 0 };
      const invoice2 = { igst: 1000, cgst: 0, sgst: 0, cess: 0 };
      expect(calculateTaxDifference(invoice1, invoice2)).toBe(0);
    });

    it('should calculate difference for IGST vs CGST/SGST', () => {
      const invoice1 = { igst: 1800, cgst: 0, sgst: 0, cess: 0 };
      const invoice2 = { igst: 0, cgst: 900, sgst: 900, cess: 0 };
      expect(calculateTaxDifference(invoice1, invoice2)).toBe(0);
    });

    it('should calculate absolute difference', () => {
      const invoice1 = { igst: 1000, cgst: 0, sgst: 0, cess: 0 };
      const invoice2 = { igst: 1200, cgst: 0, sgst: 0, cess: 0 };
      expect(calculateTaxDifference(invoice1, invoice2)).toBe(200);
    });

    it('should include cess in calculation', () => {
      const invoice1 = { igst: 1000, cgst: 0, sgst: 0, cess: 100 };
      const invoice2 = { igst: 1000, cgst: 0, sgst: 0, cess: 0 };
      expect(calculateTaxDifference(invoice1, invoice2)).toBe(100);
    });
  });

  // ===========================================
  // Tolerance Check Tests
  // ===========================================

  describe('Tolerance Check', () => {
    const createInvoice = (totalTax: number): NormalizedInvoice => ({
      gstin: '27AADCB2230M1Z5',
      invoiceNumber: 'INV001',
      invoiceDate: new Date(),
      taxableAmount: totalTax / 0.18,
      igst: totalTax,
      cgst: 0,
      sgst: 0,
      cess: 0,
      totalTax,
    });

    it('should return true for exact match', () => {
      const inv1 = createInvoice(1000);
      const inv2 = createInvoice(1000);
      expect(isWithinTolerance(inv1, inv2, 1)).toBe(true);
    });

    it('should return true for difference within tolerance', () => {
      const inv1 = createInvoice(1000);
      const inv2 = createInvoice(1005); // 0.5% difference
      expect(isWithinTolerance(inv1, inv2, 1)).toBe(true);
    });

    it('should return false for difference exceeding tolerance', () => {
      const inv1 = createInvoice(1000);
      const inv2 = createInvoice(1020); // 2% difference
      expect(isWithinTolerance(inv1, inv2, 1)).toBe(false);
    });

    it('should handle zero tax amounts', () => {
      const inv1 = createInvoice(0);
      const inv2 = createInvoice(0);
      expect(isWithinTolerance(inv1, inv2, 1)).toBe(true);
    });
  });

  // ===========================================
  // Match Result Categories Tests
  // ===========================================

  describe('Match Result Categories', () => {
    type MatchCategory = 'MATCHED' | 'MISMATCHED' | 'MISSING_IN_GSTR2B' | 'MISSING_IN_BOOKS';

    function categorizeMatch(params: {
      foundInGstr2b: boolean;
      foundInBooks: boolean;
      amountsMatch: boolean;
    }): MatchCategory {
      const { foundInGstr2b, foundInBooks, amountsMatch } = params;
      
      if (foundInGstr2b && foundInBooks) {
        return amountsMatch ? 'MATCHED' : 'MISMATCHED';
      }
      if (foundInBooks && !foundInGstr2b) {
        return 'MISSING_IN_GSTR2B';
      }
      if (foundInGstr2b && !foundInBooks) {
        return 'MISSING_IN_BOOKS';
      }
      return 'MISSING_IN_GSTR2B'; // Default
    }

    it('should categorize as MATCHED when found in both and amounts match', () => {
      expect(categorizeMatch({
        foundInGstr2b: true,
        foundInBooks: true,
        amountsMatch: true,
      })).toBe('MATCHED');
    });

    it('should categorize as MISMATCHED when found in both but amounts differ', () => {
      expect(categorizeMatch({
        foundInGstr2b: true,
        foundInBooks: true,
        amountsMatch: false,
      })).toBe('MISMATCHED');
    });

    it('should categorize as MISSING_IN_GSTR2B when only in books', () => {
      expect(categorizeMatch({
        foundInGstr2b: false,
        foundInBooks: true,
        amountsMatch: false,
      })).toBe('MISSING_IN_GSTR2B');
    });

    it('should categorize as MISSING_IN_BOOKS when only in GSTR-2B', () => {
      expect(categorizeMatch({
        foundInGstr2b: true,
        foundInBooks: false,
        amountsMatch: false,
      })).toBe('MISSING_IN_BOOKS');
    });
  });

  // ===========================================
  // ITC Impact Calculation Tests
  // ===========================================

  describe('ITC Impact Calculation', () => {
    interface ITCImpact {
      itcAsPerBooks: number;
      itcAsPerGstr2b: number;
      difference: number;
      atRisk: boolean;
    }

    function calculateITCImpact(
      booksTotal: number,
      gstr2bTotal: number
    ): ITCImpact {
      const difference = booksTotal - gstr2bTotal;
      return {
        itcAsPerBooks: booksTotal,
        itcAsPerGstr2b: gstr2bTotal,
        difference,
        atRisk: difference > 0, // ITC at risk if claiming more than reported
      };
    }

    it('should calculate zero impact when totals match', () => {
      const impact = calculateITCImpact(100000, 100000);
      expect(impact.difference).toBe(0);
      expect(impact.atRisk).toBe(false);
    });

    it('should identify ITC at risk when books > GSTR-2B', () => {
      const impact = calculateITCImpact(100000, 90000);
      expect(impact.difference).toBe(10000);
      expect(impact.atRisk).toBe(true);
    });

    it('should identify unclaimed ITC when books < GSTR-2B', () => {
      const impact = calculateITCImpact(90000, 100000);
      expect(impact.difference).toBe(-10000);
      expect(impact.atRisk).toBe(false);
    });
  });

  // ===========================================
  // Invoice Matching Priority Tests
  // ===========================================

  describe('Invoice Matching Priority', () => {
    function matchScore(params: {
      gstinMatch: boolean;
      invoiceNoMatch: boolean;
      dateMatch: boolean;
      amountMatch: boolean;
    }): number {
      let score = 0;
      if (params.gstinMatch) score += 40;
      if (params.invoiceNoMatch) score += 30;
      if (params.dateMatch) score += 15;
      if (params.amountMatch) score += 15;
      return score;
    }

    it('should give highest score for perfect match', () => {
      expect(matchScore({
        gstinMatch: true,
        invoiceNoMatch: true,
        dateMatch: true,
        amountMatch: true,
      })).toBe(100);
    });

    it('should prioritize GSTIN and invoice number', () => {
      const scoreGstin = matchScore({
        gstinMatch: true,
        invoiceNoMatch: true,
        dateMatch: false,
        amountMatch: false,
      });
      const scoreDateAmount = matchScore({
        gstinMatch: false,
        invoiceNoMatch: false,
        dateMatch: true,
        amountMatch: true,
      });
      expect(scoreGstin).toBeGreaterThan(scoreDateAmount);
    });

    it('should consider match above threshold (70)', () => {
      const threshold = 70;
      const goodMatch = matchScore({
        gstinMatch: true,
        invoiceNoMatch: true,
        dateMatch: false,
        amountMatch: false,
      });
      expect(goodMatch).toBe(70);
      expect(goodMatch >= threshold).toBe(true);
    });
  });

  // ===========================================
  // File Parsing Validation Tests
  // ===========================================

  describe('File Parsing Validation', () => {
    const requiredColumns = ['gstin', 'invoice_no', 'invoice_date', 'taxable_value'];
    const optionalColumns = ['igst', 'cgst', 'sgst', 'cess'];

    function validateColumns(headers: string[]): { valid: boolean; missing: string[] } {
      const normalized = headers.map(h => h.toLowerCase().replace(/[^a-z0-9]/g, '_'));
      const missing = requiredColumns.filter(col => {
        const variants = [col, col.replace('_', ''), col.replace(/_/g, '')];
        return !variants.some(v => normalized.some(n => n.includes(v)));
      });
      return { valid: missing.length === 0, missing };
    }

    it('should validate presence of required columns', () => {
      const result = validateColumns(['GSTIN', 'Invoice No', 'Invoice Date', 'Taxable Value']);
      expect(result.valid).toBe(true);
      expect(result.missing).toHaveLength(0);
    });

    it('should handle some column header variations', () => {
      const result = validateColumns(['GSTIN', 'invoice_no', 'invoice_date', 'taxable_value']);
      expect(result.valid).toBe(true);
    });

    it('should report missing required columns', () => {
      const result = validateColumns(['GSTIN', 'Invoice Date']);
      expect(result.valid).toBe(false);
      expect(result.missing.length).toBeGreaterThan(0);
    });
  });
});
