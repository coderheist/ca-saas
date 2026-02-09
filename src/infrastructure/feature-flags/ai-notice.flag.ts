// ===========================================
// Feature Flag - AI Notice Module
// ===========================================
// Kill switch for AI notice analysis
// ===========================================

/**
 * Check if AI notice analysis is enabled
 * 
 * Disable instantly if:
 * - AI hallucinations detected
 * - Cost spike occurs
 * - Compliance risk identified
 * - Legal team requests
 * 
 * Set FEATURE_AI_NOTICE=false to disable
 */
export function isAINoticeEnabled(): boolean {
  return process.env.FEATURE_AI_NOTICE !== 'false';
}

/**
 * Check if notice upload is enabled (independent of AI)
 * Notices can be uploaded even if AI is disabled
 */
export function isNoticeUploadEnabled(): boolean {
  return process.env.FEATURE_NOTICE_UPLOAD !== 'false';
}

/**
 * Check if notice PDF extraction is enabled
 * Can be disabled if PDF library has issues
 */
export function isPDFExtractionEnabled(): boolean {
  if (!isNoticeUploadEnabled()) {
    return false;
  }
  return process.env.FEATURE_PDF_EXTRACTION !== 'false';
}

/**
 * Check if Gemini provider is enabled as fallback
 */
export function isGeminiEnabled(): boolean {
  if (!isAINoticeEnabled()) {
    return false;
  }
  return process.env.FEATURE_GEMINI_FALLBACK === 'true';
}

/**
 * Get maximum allowed AI calls per firm per day
 * For cost control
 */
export function getAICallsLimitPerDay(): number {
  const limit = parseInt(process.env.AI_DAILY_LIMIT_PER_FIRM || '100', 10);
  return isNaN(limit) ? 100 : limit;
}

/**
 * Get AI cost threshold for alerts (USD)
 */
export function getAICostAlertThreshold(): number {
  const threshold = parseFloat(process.env.AI_COST_ALERT_THRESHOLD || '50');
  return isNaN(threshold) ? 50 : threshold;
}

/**
 * Check if guardrails are in strict mode
 * Strict mode = reject anything that might be advice
 * Non-strict mode = sanitize and continue
 */
export function isGuardrailStrictMode(): boolean {
  return process.env.AI_GUARDRAIL_MODE === 'strict';
}

/**
 * Get configured AI model
 */
export function getConfiguredAIModel(): string {
  return process.env.AI_MODEL || 'gpt-4o';
}

/**
 * Feature flag status summary for debugging
 */
export function getAINoticeFeatureStatus(): {
  aiNoticeEnabled: boolean;
  noticeUploadEnabled: boolean;
  pdfExtractionEnabled: boolean;
  geminiEnabled: boolean;
  guardrailStrictMode: boolean;
  dailyLimit: number;
  model: string;
} {
  return {
    aiNoticeEnabled: isAINoticeEnabled(),
    noticeUploadEnabled: isNoticeUploadEnabled(),
    pdfExtractionEnabled: isPDFExtractionEnabled(),
    geminiEnabled: isGeminiEnabled(),
    guardrailStrictMode: isGuardrailStrictMode(),
    dailyLimit: getAICallsLimitPerDay(),
    model: getConfiguredAIModel(),
  };
}
