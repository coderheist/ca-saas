// ===========================================
// Compliance Module - Compliance Rules
// ===========================================
// Deterministic rules for compliance task generation
// ===========================================

import type { 
  ComplianceRule, 
  ComplianceTaskType, 
  FilingFrequency,
  ClientComplianceProfile 
} from './compliance.types';

// ===========================================
// GST Compliance Rules
// ===========================================

const GST_RULES: ComplianceRule[] = [
  {
    taskType: 'GSTR1_FILING',
    title: 'GSTR-1 Filing',
    description: 'Monthly/Quarterly return for outward supplies',
    frequency: 'MONTHLY', // Can be overridden to QUARTERLY based on client
    dueDayOfMonth: 11, // 11th of following month (13th for QRMP)
    applicableGstTypes: ['REGULAR'],
    priority: 'HIGH',
  },
  {
    taskType: 'GSTR3B_FILING',
    title: 'GSTR-3B Filing',
    description: 'Monthly/Quarterly summary return with tax payment',
    frequency: 'MONTHLY',
    dueDayOfMonth: 20, // 20th of following month (22nd/24th for QRMP)
    applicableGstTypes: ['REGULAR'],
    priority: 'HIGH',
  },
  {
    taskType: 'GSTR9_FILING',
    title: 'GSTR-9 Annual Return',
    description: 'Annual return for regular taxpayers',
    frequency: 'ANNUALLY',
    dueDayOfMonth: 31, // December 31st of following FY
    applicableGstTypes: ['REGULAR'],
    priority: 'HIGH',
  },
  {
    taskType: 'GSTR9C_FILING',
    title: 'GSTR-9C Reconciliation Statement',
    description: 'Annual audit reconciliation for turnover > 5 crore',
    frequency: 'ANNUALLY',
    dueDayOfMonth: 31, // December 31st of following FY
    applicableGstTypes: ['REGULAR'],
    priority: 'HIGH',
  },
  {
    taskType: 'GST_PAYMENT',
    title: 'GST Payment',
    description: 'Monthly/Quarterly GST payment',
    frequency: 'MONTHLY',
    dueDayOfMonth: 20, // Same as GSTR-3B
    applicableGstTypes: ['REGULAR', 'COMPOSITION'],
    priority: 'URGENT',
  },
];

// ===========================================
// Income Tax Rules
// ===========================================

const INCOME_TAX_RULES: ComplianceRule[] = [
  {
    taskType: 'ITR_FILING',
    title: 'Income Tax Return Filing',
    description: 'Annual income tax return',
    frequency: 'ANNUALLY',
    dueDayOfMonth: 31, // July 31 (non-audit), Oct 31 (audit)
    applicableGstTypes: null, // Applies to all
    priority: 'HIGH',
  },
  {
    taskType: 'ADVANCE_TAX',
    title: 'Advance Tax Payment',
    description: 'Quarterly advance tax installment',
    frequency: 'QUARTERLY',
    dueDayOfMonth: 15, // 15th of Jun, Sep, Dec, Mar
    applicableGstTypes: null,
    priority: 'HIGH',
  },
  {
    taskType: 'TDS_RETURN',
    title: 'TDS Return Filing',
    description: 'Quarterly TDS return (24Q, 26Q, 27Q)',
    frequency: 'QUARTERLY',
    dueDayOfMonth: 31, // End of month following quarter
    applicableGstTypes: null,
    priority: 'HIGH',
  },
  {
    taskType: 'TDS_PAYMENT',
    title: 'TDS Payment',
    description: 'Monthly TDS payment',
    frequency: 'MONTHLY',
    dueDayOfMonth: 7, // 7th of following month
    applicableGstTypes: null,
    priority: 'URGENT',
  },
];

// ===========================================
// All Rules Combined
// ===========================================

export const ALL_COMPLIANCE_RULES: ComplianceRule[] = [
  ...GST_RULES,
  ...INCOME_TAX_RULES,
];

// ===========================================
// Rule Lookup Functions
// ===========================================

/**
 * Get applicable rules for a client based on their profile
 */
export function getApplicableRules(profile: ClientComplianceProfile): ComplianceRule[] {
  const rules: ComplianceRule[] = [];

  for (const rule of ALL_COMPLIANCE_RULES) {
    // Check if rule applies to this client's GST type
    if (rule.applicableGstTypes !== null) {
      // GST-specific rule
      if (!profile.gstRegistered) continue;
      if (!rule.applicableGstTypes.includes(profile.gstType || '')) continue;
    }

    // Adjust frequency based on client's filing frequency
    const adjustedRule = { ...rule };
    
    // For GST rules, respect client's filing frequency
    if (rule.taskType.startsWith('GSTR') || rule.taskType === 'GST_PAYMENT') {
      if (profile.filingFrequency === 'QUARTERLY' && rule.frequency === 'MONTHLY') {
        adjustedRule.frequency = 'QUARTERLY';
        // Adjust due dates for QRMP scheme
        if (rule.taskType === 'GSTR1_FILING') {
          adjustedRule.dueDayOfMonth = 13;
        } else if (rule.taskType === 'GSTR3B_FILING' || rule.taskType === 'GST_PAYMENT') {
          adjustedRule.dueDayOfMonth = 22; // Simplified, actual varies by state
        }
      }
    }

    rules.push(adjustedRule);
  }

  return rules;
}

/**
 * Get rule by task type
 */
export function getRuleByType(taskType: ComplianceTaskType): ComplianceRule | undefined {
  return ALL_COMPLIANCE_RULES.find(r => r.taskType === taskType);
}

/**
 * Get GST-specific rules
 */
export function getGstRules(): ComplianceRule[] {
  return ALL_COMPLIANCE_RULES.filter(r => 
    r.taskType.startsWith('GSTR') || r.taskType.startsWith('GST_')
  );
}

/**
 * Get income tax rules
 */
export function getIncomeTaxRules(): ComplianceRule[] {
  return ALL_COMPLIANCE_RULES.filter(r => 
    r.taskType === 'ITR_FILING' || 
    r.taskType.startsWith('TDS') || 
    r.taskType === 'ADVANCE_TAX'
  );
}

/**
 * Check if a task type is applicable for a period based on frequency
 */
export function isTaskApplicableForPeriod(
  rule: ComplianceRule,
  period: string // YYYY-MM
): boolean {
  const [year, month] = period.split('-').map(Number);

  switch (rule.frequency) {
    case 'MONTHLY':
      return true;
    
    case 'QUARTERLY':
      // Q1: Apr-Jun (period 04,05,06 → generate for 06)
      // Q2: Jul-Sep (period 07,08,09 → generate for 09)
      // Q3: Oct-Dec (period 10,11,12 → generate for 12)
      // Q4: Jan-Mar (period 01,02,03 → generate for 03)
      return [3, 6, 9, 12].includes(month);
    
    case 'ANNUALLY':
      // Generate annually tasks only in March (FY end)
      return month === 3;
    
    default:
      return false;
  }
}

/**
 * Get the quarter for a given month
 */
export function getQuarterForMonth(month: number): string {
  if (month >= 4 && month <= 6) return 'Q1';
  if (month >= 7 && month <= 9) return 'Q2';
  if (month >= 10 && month <= 12) return 'Q3';
  return 'Q4'; // Jan-Mar
}

/**
 * Get financial year for a date
 */
export function getFinancialYear(date: Date): string {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  
  if (month >= 4) {
    return `${year}-${(year + 1).toString().slice(-2)}`;
  }
  return `${year - 1}-${year.toString().slice(-2)}`;
}
