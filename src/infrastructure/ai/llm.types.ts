// ===========================================
// AI Infrastructure - LLM Types
// ===========================================
// Type definitions for LLM client interactions
// ===========================================

export interface LLMConfig {
  provider: 'openai' | 'gemini';
  model: string;
  temperature: number;
  maxTokens: number;
  timeout: number;
}

export interface LLMRequest {
  systemPrompt: string;
  userPrompt: string;
  config?: Partial<LLMConfig>;
}

export interface LLMResponse {
  content: string;
  tokensUsed: number;
  model: string;
  finishReason: string;
  responseTime: number;
}

export interface LLMError {
  code: string;
  message: string;
  provider: string;
  retryable: boolean;
}

export const DEFAULT_LLM_CONFIG: LLMConfig = {
  provider: 'gemini',
  model: 'gemini-3-flash-preview',
  temperature: 0.3,  // Lower for more consistent, factual outputs
  maxTokens: 4000,
  timeout: 60000,    // 60 seconds
};

// Safety limits
export const LLM_SAFETY_LIMITS = {
  maxInputTokens: 15000,
  maxOutputTokens: 4000,
  maxRequestsPerMinute: 20,
  maxCostPerRequest: 0.50,  // USD
};

// Error codes
export const LLM_ERROR_CODES = {
  RATE_LIMITED: 'RATE_LIMITED',
  TIMEOUT: 'TIMEOUT',
  INVALID_RESPONSE: 'INVALID_RESPONSE',
  CONTENT_FILTERED: 'CONTENT_FILTERED',
  API_ERROR: 'API_ERROR',
  PROVIDER_UNAVAILABLE: 'PROVIDER_UNAVAILABLE',
} as const;

export type LLMErrorCode = keyof typeof LLM_ERROR_CODES;
