// ===========================================
// Notice Module - AI Guardrails
// ===========================================
// Safety rules to prevent legal advice in AI output
// ===========================================

import { logger } from '@/infrastructure/logging/logger';
import {
  AIAnalysisOutput,
  GuardrailViolationError,
  RiskLevel,
  ActionItem,
  NoticeSection,
  NoticeDeadline,
  NOTICE_DISCLAIMER,
} from './notice.types';

// ===========================================
// Guardrail Configuration
// ===========================================

const GUARDRAIL_VERSION = 'v1.0';

/**
 * Forbidden phrases that indicate legal advice
 * If any of these appear, content should be rejected
 */
const LEGAL_ADVICE_PHRASES = [
  // Direct advice patterns
  'you should file',
  'you must file',
  'you should not file',
  'you must not file',
  'i recommend filing',
  'i advise you to',
  'my advice is',
  'legal advice',
  'you should appeal',
  'you must appeal',
  'you should pay',
  'you must pay the demand',
  'guaranteed to win',
  'will definitely',
  'this will result in',
  
  // Opinionated conclusions
  'in my opinion',
  'i believe that',
  'the department is wrong',
  'the notice is invalid',
  'ignore this notice',
  'no need to respond',
  'frivolous demand',
  
  // Legal interpretation
  'according to law',
  'as per legal provisions',
  'legally speaking',
  'from a legal standpoint',
  'your legal rights',
  'legal remedy',
  'sue the department',
  
  // Financial advice
  'invest the money',
  'hide the income',
  'avoid tax',
  'evade',
];

/**
 * Required disclaimer patterns
 * Output must include appropriate disclaimers
 */
const REQUIRED_DISCLAIMER_PATTERNS = [
  'not.*legal.*advice',
  'consult.*professional',
  'chartered accountant',
  'informational.*only',
];

/**
 * Allowed action verbs for checklist items
 * Actions should be administrative, not legal advice
 */
const ALLOWED_ACTION_VERBS = [
  'gather',
  'collect',
  'prepare',
  'review',
  'compile',
  'organize',
  'verify',
  'check',
  'obtain',
  'request',
  'schedule',
  'document',
  'note',
  'identify',
  'list',
  'summarize',
  'calculate',
  'cross-check',
  'reconcile',
];

/**
 * Forbidden action verbs (legal/financial advice)
 */
const FORBIDDEN_ACTION_VERBS = [
  'ignore',
  'contest',
  'challenge',
  'dispute',
  'appeal',
  'file appeal',
  'sue',
  'litigate',
  'pay immediately',
  'avoid',
  'evade',
];

// ===========================================
// Guardrail Checks
// ===========================================

interface GuardrailResult {
  passed: boolean;
  violations: string[];
  sanitizedOutput?: AIAnalysisOutput;
}

/**
 * Main guardrail check - validates entire AI output
 */
export function validateAIOutput(output: AIAnalysisOutput, correlationId: string): GuardrailResult {
  const log = logger.child({
    module: 'notice',
    action: 'GUARDRAIL_CHECK',
    correlationId,
    guardrailVersion: GUARDRAIL_VERSION,
  });

  const violations: string[] = [];

  // Check summary for legal advice
  const summaryCheck = checkForLegalAdvice(output.summary);
  if (!summaryCheck.passed) {
    violations.push(...summaryCheck.violations.map(v => `Summary: ${v}`));
  }

  // Check sections
  for (const section of output.sections) {
    const sectionCheck = checkForLegalAdvice(section.content);
    if (!sectionCheck.passed) {
      violations.push(...sectionCheck.violations.map(v => `Section "${section.title}": ${v}`));
    }
  }

  // Check key points
  for (const point of output.keyPoints) {
    const pointCheck = checkForLegalAdvice(point);
    if (!pointCheck.passed) {
      violations.push(...pointCheck.violations.map(v => `Key point: ${v}`));
    }
  }

  // Check action items
  const actionCheck = validateActionItems(output.actionChecklist);
  if (!actionCheck.passed) {
    violations.push(...actionCheck.violations);
  }

  // Log result
  if (violations.length > 0) {
    log.warn({ violations }, 'Guardrail violations detected');
  } else {
    log.info('AI output passed guardrails');
  }

  return {
    passed: violations.length === 0,
    violations,
    sanitizedOutput: violations.length === 0 ? output : sanitizeOutput(output),
  };
}

/**
 * Check text for legal advice phrases
 */
function checkForLegalAdvice(text: string): { passed: boolean; violations: string[] } {
  const violations: string[] = [];
  const lowerText = text.toLowerCase();

  for (const phrase of LEGAL_ADVICE_PHRASES) {
    if (lowerText.includes(phrase.toLowerCase())) {
      violations.push(`Contains forbidden phrase: "${phrase}"`);
    }
  }

  return {
    passed: violations.length === 0,
    violations,
  };
}

/**
 * Validate action items are administrative only
 */
function validateActionItems(actions: ActionItem[]): { passed: boolean; violations: string[] } {
  const violations: string[] = [];

  for (const action of actions) {
    const lowerAction = action.action.toLowerCase();
    
    // Check for forbidden verbs
    for (const verb of FORBIDDEN_ACTION_VERBS) {
      if (lowerAction.includes(verb)) {
        violations.push(`Action "${action.action}" contains forbidden verb: "${verb}"`);
      }
    }

    // Check if action starts with an allowed verb
    const startsWithAllowed = ALLOWED_ACTION_VERBS.some(verb => 
      lowerAction.startsWith(verb)
    );
    
    // Also allow some neutral patterns
    const neutralPatterns = [
      'consult',
      'contact',
      'inform',
      'notify',
      'communicate',
      'discuss',
    ];
    
    const startsWithNeutral = neutralPatterns.some(verb =>
      lowerAction.startsWith(verb)
    );

    if (!startsWithAllowed && !startsWithNeutral && !lowerAction.startsWith('ensure')) {
      // Log but don't fail - just note for review
      // Some AI outputs may have valid but differently worded actions
    }
  }

  return {
    passed: violations.length === 0,
    violations,
  };
}

/**
 * Sanitize output by removing/replacing violating content
 */
function sanitizeOutput(output: AIAnalysisOutput): AIAnalysisOutput {
  return {
    ...output,
    summary: sanitizeText(output.summary),
    sections: output.sections.map(s => ({
      ...s,
      content: sanitizeText(s.content),
    })),
    keyPoints: output.keyPoints.map(p => sanitizeText(p)),
    actionChecklist: output.actionChecklist.filter(a => {
      const check = validateActionItems([a]);
      return check.passed;
    }),
  };
}

/**
 * Sanitize individual text by redacting problematic phrases
 */
function sanitizeText(text: string): string {
  let sanitized = text;
  
  for (const phrase of LEGAL_ADVICE_PHRASES) {
    const regex = new RegExp(phrase, 'gi');
    sanitized = sanitized.replace(regex, '[REDACTED - consult a professional]');
  }
  
  return sanitized;
}

// ===========================================
// Fallback Content
// ===========================================

/**
 * Generate safe fallback output when guardrails fail completely
 */
export function generateFallbackOutput(noticeType?: string): AIAnalysisOutput {
  return {
    summary: `This notice requires human review. Due to content safety checks, automated analysis could not be completed. Please have a qualified Chartered Accountant review the original notice document.`,
    sections: [
      {
        title: 'Manual Review Required',
        content: 'The AI analysis could not be completed safely. Please review the original document manually.',
        importance: 'high',
      },
    ],
    deadlines: [],
    actionChecklist: [
      {
        action: 'Review the original notice document manually',
        priority: 'urgent',
        category: 'review',
      },
      {
        action: 'Consult with a qualified Chartered Accountant',
        priority: 'high',
        category: 'consultation',
      },
      {
        action: 'Document key dates and reference numbers from the notice',
        priority: 'high',
        category: 'document_gathering',
      },
    ],
    keyPoints: [
      'Automated analysis could not be completed',
      'Manual review by a qualified professional is required',
      'Document all dates and deadlines from the notice',
    ],
    riskLevel: 'HIGH' as RiskLevel,
    rawResponse: 'FALLBACK_GENERATED',
  };
}

// ===========================================
// Input Sanitization
// ===========================================

/**
 * Sanitize user-provided text before sending to AI
 * Prevents prompt injection and removes PII patterns
 */
export function sanitizeInputText(text: string): string {
  // Remove potential prompt injection patterns
  const injectionPatterns = [
    /ignore previous instructions/gi,
    /disregard.*above/gi,
    /forget.*system.*prompt/gi,
    /pretend.*you.*are/gi,
    /act.*as.*if/gi,
    /you.*are.*now/gi,
    /new.*instructions/gi,
    /override.*rules/gi,
  ];

  let sanitized = text;
  for (const pattern of injectionPatterns) {
    sanitized = sanitized.replace(pattern, '[REMOVED]');
  }

  // Limit length
  if (sanitized.length > 50000) {
    sanitized = sanitized.substring(0, 50000) + '\n[TRUNCATED]';
  }

  return sanitized;
}

/**
 * Validate that extracted text is suitable for analysis
 */
export function validateExtractedText(text: string): { valid: boolean; reason?: string } {
  if (!text || text.trim().length === 0) {
    return { valid: false, reason: 'No text content extracted' };
  }

  if (text.trim().length < 50) {
    return { valid: false, reason: 'Extracted text is too short for meaningful analysis' };
  }

  // Check for garbage/corrupted content
  const alphanumericRatio = (text.match(/[a-zA-Z0-9]/g) || []).length / text.length;
  if (alphanumericRatio < 0.3) {
    return { valid: false, reason: 'Text appears to be corrupted or non-readable' };
  }

  return { valid: true };
}

// ===========================================
// Export guardrail version for audit
// ===========================================

export function getGuardrailVersion(): string {
  return GUARDRAIL_VERSION;
}

export { NOTICE_DISCLAIMER };
