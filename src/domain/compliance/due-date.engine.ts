// ===========================================
// Compliance Module - Due Date Engine
// ===========================================
// Deterministic due date calculation logic
// ===========================================

import type { ComplianceTaskType, ComplianceRule, FilingFrequency } from './compliance.types';
import { getRuleByType, getQuarterForMonth } from './compliance.rules';

// ===========================================
// Due Date Calculation
// ===========================================

/**
 * Calculate the due date for a compliance task
 * @param taskType - Type of compliance task
 * @param period - Period in YYYY-MM format
 * @param filingFrequency - Client's filing frequency
 * @returns Due date for the task
 */
export function calculateDueDate(
  taskType: ComplianceTaskType,
  period: string,
  filingFrequency: FilingFrequency = 'MONTHLY'
): Date {
  const [year, month] = period.split('-').map(Number);
  const rule = getRuleByType(taskType);
  
  if (!rule) {
    // Default: end of following month
    return new Date(year, month, 0); // Last day of current month
  }

  switch (taskType) {
    // ===========================================
    // GST Due Dates
    // ===========================================
    case 'GSTR1_FILING':
      return calculateGstr1DueDate(year, month, filingFrequency);
    
    case 'GSTR3B_FILING':
      return calculateGstr3bDueDate(year, month, filingFrequency);
    
    case 'GSTR9_FILING':
    case 'GSTR9C_FILING':
      return calculateGstr9DueDate(year, month);
    
    case 'GST_PAYMENT':
      return calculateGstr3bDueDate(year, month, filingFrequency); // Same as GSTR-3B
    
    // ===========================================
    // Income Tax Due Dates
    // ===========================================
    case 'ITR_FILING':
      return calculateItrDueDate(year, month);
    
    case 'ADVANCE_TAX':
      return calculateAdvanceTaxDueDate(year, month);
    
    case 'TDS_RETURN':
      return calculateTdsDueDate(year, month);
    
    case 'TDS_PAYMENT':
      return calculateTdsPaymentDueDate(year, month);
    
    // ===========================================
    // Default
    // ===========================================
    default:
      // Use rule's default due day in following month
      return new Date(year, month, rule.dueDayOfMonth);
  }
}

// ===========================================
// GST Due Date Helpers
// ===========================================

/**
 * GSTR-1 Due Date
 * Monthly: 11th of following month
 * Quarterly (QRMP): 13th of month following quarter
 */
function calculateGstr1DueDate(
  year: number,
  month: number,
  frequency: FilingFrequency
): Date {
  if (frequency === 'QUARTERLY') {
    // Due 13th of month following quarter end
    const quarterEndMonth = getQuarterEndMonth(month);
    const dueMonth = quarterEndMonth + 1;
    const dueYear = dueMonth > 12 ? year + 1 : year;
    return new Date(dueYear, (dueMonth - 1) % 12, 13);
  }
  
  // Monthly: 11th of following month
  const dueMonth = month + 1;
  const dueYear = dueMonth > 12 ? year + 1 : year;
  return new Date(dueYear, (dueMonth - 1) % 12, 11);
}

/**
 * GSTR-3B Due Date
 * Monthly: 20th of following month
 * Quarterly (QRMP): 22nd/24th of month following quarter (simplified to 22nd)
 */
function calculateGstr3bDueDate(
  year: number,
  month: number,
  frequency: FilingFrequency
): Date {
  if (frequency === 'QUARTERLY') {
    const quarterEndMonth = getQuarterEndMonth(month);
    const dueMonth = quarterEndMonth + 1;
    const dueYear = dueMonth > 12 ? year + 1 : year;
    return new Date(dueYear, (dueMonth - 1) % 12, 22);
  }
  
  // Monthly: 20th of following month
  const dueMonth = month + 1;
  const dueYear = dueMonth > 12 ? year + 1 : year;
  return new Date(dueYear, (dueMonth - 1) % 12, 20);
}

/**
 * GSTR-9/9C Due Date
 * December 31st of following financial year
 */
function calculateGstr9DueDate(year: number, month: number): Date {
  // For FY 2024-25 (Apr 2024 - Mar 2025), due date is Dec 31, 2025
  // Period is March of FY end
  const fyEndYear = month >= 4 ? year + 1 : year;
  return new Date(fyEndYear, 11, 31); // December 31st
}

// ===========================================
// Income Tax Due Date Helpers
// ===========================================

/**
 * ITR Due Date
 * Non-audit: July 31st
 * Audit: October 31st
 * Simplified to July 31st
 */
function calculateItrDueDate(year: number, month: number): Date {
  // For FY ending March, ITR due July 31 of same calendar year
  const fyEndYear = month >= 4 ? year + 1 : year;
  return new Date(fyEndYear, 6, 31); // July 31st
}

/**
 * Advance Tax Due Dates
 * Q1: June 15 (15%)
 * Q2: September 15 (45%)
 * Q3: December 15 (75%)
 * Q4: March 15 (100%)
 */
function calculateAdvanceTaxDueDate(year: number, month: number): Date {
  // Determine which advance tax installment based on month
  if (month >= 4 && month <= 6) {
    return new Date(year, 5, 15); // June 15
  } else if (month >= 7 && month <= 9) {
    return new Date(year, 8, 15); // September 15
  } else if (month >= 10 && month <= 12) {
    return new Date(year, 11, 15); // December 15
  } else {
    return new Date(year, 2, 15); // March 15
  }
}

/**
 * TDS Return Due Dates
 * Q1 (Apr-Jun): July 31
 * Q2 (Jul-Sep): October 31
 * Q3 (Oct-Dec): January 31
 * Q4 (Jan-Mar): May 31
 */
function calculateTdsDueDate(year: number, month: number): Date {
  if (month >= 4 && month <= 6) {
    return new Date(year, 6, 31); // July 31
  } else if (month >= 7 && month <= 9) {
    return new Date(year, 9, 31); // October 31
  } else if (month >= 10 && month <= 12) {
    return new Date(year + 1, 0, 31); // January 31 next year
  } else {
    return new Date(year, 4, 31); // May 31
  }
}

/**
 * TDS Payment Due Date
 * 7th of following month (except March: 30th April)
 */
function calculateTdsPaymentDueDate(year: number, month: number): Date {
  if (month === 3) {
    // March TDS due April 30
    return new Date(year, 3, 30);
  }
  
  const dueMonth = month + 1;
  const dueYear = dueMonth > 12 ? year + 1 : year;
  return new Date(dueYear, (dueMonth - 1) % 12, 7);
}

// ===========================================
// Helper Functions
// ===========================================

/**
 * Get the end month of the quarter containing the given month
 */
function getQuarterEndMonth(month: number): number {
  if (month >= 4 && month <= 6) return 6;   // Q1: June
  if (month >= 7 && month <= 9) return 9;   // Q2: September
  if (month >= 10 && month <= 12) return 12; // Q3: December
  return 3; // Q4: March
}

/**
 * Check if a date is past due
 */
export function isPastDue(dueDate: Date): boolean {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dueDate);
  due.setHours(0, 0, 0, 0);
  return today > due;
}

/**
 * Check if a date is due within N days
 */
export function isDueSoon(dueDate: Date, daysThreshold: number = 7): boolean {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dueDate);
  due.setHours(0, 0, 0, 0);
  
  const diffTime = due.getTime() - today.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  return diffDays >= 0 && diffDays <= daysThreshold;
}

/**
 * Get days until due
 */
export function getDaysUntilDue(dueDate: Date): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dueDate);
  due.setHours(0, 0, 0, 0);
  
  const diffTime = due.getTime() - today.getTime();
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

/**
 * Format period for display
 */
export function formatPeriod(period: string): string {
  const [year, month] = period.split('-');
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  return `${monthNames[parseInt(month) - 1]} ${year}`;
}

/**
 * Get current period in YYYY-MM format
 */
export function getCurrentPeriod(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = (now.getMonth() + 1).toString().padStart(2, '0');
  return `${year}-${month}`;
}

/**
 * Get previous period in YYYY-MM format
 */
export function getPreviousPeriod(period: string): string {
  const [year, month] = period.split('-').map(Number);
  const prevMonth = month === 1 ? 12 : month - 1;
  const prevYear = month === 1 ? year - 1 : year;
  return `${prevYear}-${prevMonth.toString().padStart(2, '0')}`;
}

/**
 * Get next period in YYYY-MM format
 */
export function getNextPeriod(period: string): string {
  const [year, month] = period.split('-').map(Number);
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  return `${nextYear}-${nextMonth.toString().padStart(2, '0')}`;
}
