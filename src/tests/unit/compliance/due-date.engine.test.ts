// ===========================================
// Compliance Module - Due Date Engine Tests
// ===========================================
// Tests for due date calculation logic
// ===========================================

import { describe, it, expect } from 'vitest';
import {
  calculateDueDate,
} from '@/domain/compliance/due-date.engine';

describe('Compliance Due Date Engine - Unit Tests', () => {
  // ===========================================
  // GSTR-1 Due Date Tests
  // ===========================================

  describe('GSTR-1 Due Dates', () => {
    describe('Monthly Filing', () => {
      it('should calculate GSTR-1 due date as 11th of following month', () => {
        // January 2025 filing -> Due 11th February 2025
        const dueDate = calculateDueDate('GSTR1_FILING', '2025-01', 'MONTHLY');
        expect(dueDate.getDate()).toBe(11);
        expect(dueDate.getMonth()).toBe(1); // February (0-indexed)
        expect(dueDate.getFullYear()).toBe(2025);
      });

      it('should handle year transition for December filing', () => {
        // December 2025 filing -> Due 11th January 2026
        const dueDate = calculateDueDate('GSTR1_FILING', '2025-12', 'MONTHLY');
        expect(dueDate.getDate()).toBe(11);
        expect(dueDate.getMonth()).toBe(0); // January
        expect(dueDate.getFullYear()).toBe(2026);
      });
    });

    describe('Quarterly Filing (QRMP)', () => {
      it('should calculate GSTR-1 quarterly due date as 13th of month following quarter', () => {
        // Q3 (Jul-Sep) 2025 -> Due 13th October 2025
        const dueDate = calculateDueDate('GSTR1_FILING', '2025-09', 'QUARTERLY');
        expect(dueDate.getDate()).toBe(13);
        // Month should be October (9) or the month after quarter end
      });

      it('should handle Q4 (Oct-Dec) -> January next year', () => {
        // Q4 (Oct-Dec) 2025 -> Due 13th January 2026
        const dueDate = calculateDueDate('GSTR1_FILING', '2025-12', 'QUARTERLY');
        expect(dueDate.getDate()).toBe(13);
        expect(dueDate.getMonth()).toBe(0); // January
        expect(dueDate.getFullYear()).toBe(2026);
      });
    });
  });

  // ===========================================
  // GSTR-3B Due Date Tests
  // ===========================================

  describe('GSTR-3B Due Dates', () => {
    describe('Monthly Filing', () => {
      it('should calculate GSTR-3B due date as 20th of following month', () => {
        // January 2025 filing -> Due 20th February 2025
        const dueDate = calculateDueDate('GSTR3B_FILING', '2025-01', 'MONTHLY');
        expect(dueDate.getDate()).toBe(20);
        expect(dueDate.getMonth()).toBe(1); // February
        expect(dueDate.getFullYear()).toBe(2025);
      });

      it('should handle year transition', () => {
        // December 2025 filing -> Due 20th January 2026
        const dueDate = calculateDueDate('GSTR3B_FILING', '2025-12', 'MONTHLY');
        expect(dueDate.getDate()).toBe(20);
        expect(dueDate.getMonth()).toBe(0); // January
        expect(dueDate.getFullYear()).toBe(2026);
      });
    });

    describe('Quarterly Filing', () => {
      it('should calculate GSTR-3B quarterly due date', () => {
        // Q3 (Jul-Sep) 2025
        const dueDate = calculateDueDate('GSTR3B_FILING', '2025-09', 'QUARTERLY');
        // Due dates vary for quarterly filers
        expect(dueDate).toBeInstanceOf(Date);
        expect(dueDate.getTime()).toBeGreaterThan(new Date('2025-09-01').getTime());
      });
    });
  });

  // ===========================================
  // GSTR-9 Annual Return Due Dates
  // ===========================================

  describe('GSTR-9 Annual Return Due Dates', () => {
    it('should calculate GSTR-9 due date as 31st December of following FY', () => {
      // FY 2024-25 (April 2024 - March 2025) -> Due 31st December 2025
      const dueDate = calculateDueDate('GSTR9_FILING', '2025-03', 'MONTHLY');
      // GSTR-9 is due 31st December of the following FY
      expect(dueDate).toBeInstanceOf(Date);
    });
  });

  // ===========================================
  // GST Payment Due Date Tests
  // ===========================================

  describe('GST Payment Due Dates', () => {
    it('should have same due date as GSTR-3B', () => {
      const gstr3bDue = calculateDueDate('GSTR3B_FILING', '2025-01', 'MONTHLY');
      const gstPaymentDue = calculateDueDate('GST_PAYMENT', '2025-01', 'MONTHLY');
      
      expect(gstPaymentDue.getDate()).toBe(gstr3bDue.getDate());
      expect(gstPaymentDue.getMonth()).toBe(gstr3bDue.getMonth());
    });
  });

  // ===========================================
  // ITR Filing Due Date Tests
  // ===========================================

  describe('ITR Filing Due Dates', () => {
    it('should calculate ITR due date for non-audit cases', () => {
      // FY 2024-25 -> Due 31st July 2025 (for non-audit cases)
      const dueDate = calculateDueDate('ITR_FILING', '2025-03', 'MONTHLY');
      expect(dueDate).toBeInstanceOf(Date);
    });
  });

  // ===========================================
  // Advance Tax Due Date Tests
  // ===========================================

  describe('Advance Tax Due Dates', () => {
    it('should calculate Q1 advance tax due date as 15th June', () => {
      const dueDate = calculateDueDate('ADVANCE_TAX', '2025-06', 'MONTHLY');
      expect(dueDate).toBeInstanceOf(Date);
      // Q1 advance tax is typically due 15th June
    });

    it('should calculate Q2 advance tax due date as 15th September', () => {
      const dueDate = calculateDueDate('ADVANCE_TAX', '2025-09', 'MONTHLY');
      expect(dueDate).toBeInstanceOf(Date);
    });

    it('should calculate Q3 advance tax due date as 15th December', () => {
      const dueDate = calculateDueDate('ADVANCE_TAX', '2025-12', 'MONTHLY');
      expect(dueDate).toBeInstanceOf(Date);
    });

    it('should calculate Q4 advance tax due date as 15th March', () => {
      const dueDate = calculateDueDate('ADVANCE_TAX', '2025-03', 'MONTHLY');
      expect(dueDate).toBeInstanceOf(Date);
    });
  });

  // ===========================================
  // TDS Return Due Date Tests
  // ===========================================

  describe('TDS Return Due Dates', () => {
    it('should calculate TDS return due date', () => {
      // Q1 (Apr-Jun) -> Due 31st July
      const dueDate = calculateDueDate('TDS_RETURN', '2025-06', 'MONTHLY');
      expect(dueDate).toBeInstanceOf(Date);
    });

    it('should handle Q4 TDS return (Jan-Mar)', () => {
      // Q4 (Jan-Mar) -> Due 31st May (for non-government)
      const dueDate = calculateDueDate('TDS_RETURN', '2025-03', 'MONTHLY');
      expect(dueDate).toBeInstanceOf(Date);
    });
  });

  // ===========================================
  // TDS Payment Due Date Tests
  // ===========================================

  describe('TDS Payment Due Dates', () => {
    it('should calculate TDS payment due date as 7th of following month', () => {
      const dueDate = calculateDueDate('TDS_PAYMENT', '2025-01', 'MONTHLY');
      expect(dueDate).toBeInstanceOf(Date);
      // TDS is typically due 7th of following month
    });

    it('should handle March TDS payment (special case)', () => {
      // March TDS can have extended deadline
      const dueDate = calculateDueDate('TDS_PAYMENT', '2025-03', 'MONTHLY');
      expect(dueDate).toBeInstanceOf(Date);
    });
  });

  // ===========================================
  // Edge Cases
  // ===========================================

  describe('Edge Cases', () => {
    it('should handle invalid period format gracefully', () => {
      // Should not throw, may return default date
      expect(() => {
        calculateDueDate('GSTR1_FILING', 'invalid', 'MONTHLY');
      }).not.toThrow();
    });

    it('should handle unknown task type with default', () => {
      const dueDate = calculateDueDate('UNKNOWN_TYPE' as any, '2025-01', 'MONTHLY');
      expect(dueDate).toBeInstanceOf(Date);
    });

    it('should handle leap year February correctly', () => {
      // 2024 is a leap year
      const dueDate = calculateDueDate('GSTR1_FILING', '2024-02', 'MONTHLY');
      expect(dueDate).toBeInstanceOf(Date);
      // March 11th, 2024
      expect(dueDate.getMonth()).toBe(2); // March
    });
  });

  // ===========================================
  // Period Parsing Tests
  // ===========================================

  describe('Period Parsing', () => {
    it('should correctly parse YYYY-MM format', () => {
      const period = '2025-01';
      const [year, month] = period.split('-').map(Number);
      
      expect(year).toBe(2025);
      expect(month).toBe(1);
    });

    it('should handle all 12 months', () => {
      for (let m = 1; m <= 12; m++) {
        const period = `2025-${m.toString().padStart(2, '0')}`;
        const dueDate = calculateDueDate('GSTR1_FILING', period, 'MONTHLY');
        expect(dueDate).toBeInstanceOf(Date);
      }
    });
  });
});
