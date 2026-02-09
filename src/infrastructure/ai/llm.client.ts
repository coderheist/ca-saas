// ===========================================
// AI Infrastructure - LLM Client
// ===========================================
// Safe wrapper for LLM API calls with logging
// ===========================================

import OpenAI from 'openai';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { logger } from '@/infrastructure/logging/logger';
import {
  LLMResponse,
  LLMConfig,
  DEFAULT_LLM_CONFIG,
  LLM_ERROR_CODES,
  LLM_SAFETY_LIMITS,
} from './llm.types';

// ===========================================
// Client Initialization
// ===========================================

let openaiClient: OpenAI | null = null;
let geminiClient: GoogleGenerativeAI | null = null;

function getOpenAIClient(): OpenAI {
  if (!openaiClient) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY is not configured');
    }
    openaiClient = new OpenAI({ apiKey });
  }
  return openaiClient;
}

function getGeminiClient(): GoogleGenerativeAI {
  if (!geminiClient) {
    const apiKey = process.env.GOOGLE_AI_API_KEY;
    if (!apiKey) {
      throw new Error('GOOGLE_AI_API_KEY is not configured');
    }
    geminiClient = new GoogleGenerativeAI(apiKey);
  }
  return geminiClient;
}

// ===========================================
// Main LLM Call Function
// ===========================================

/**
 * Call LLM with safety wrappers
 * This is the ONLY way to call LLMs in this module
 */
export async function callLLM(
  systemPrompt: string,
  userPrompt: string,
  correlationId: string,
  config: Partial<LLMConfig> = {}
): Promise<LLMResponse> {
  const finalConfig: LLMConfig = {
    ...DEFAULT_LLM_CONFIG,
    ...config,
  };

  const log = logger.child({
    module: 'ai',
    action: 'LLM_CALL',
    correlationId,
    provider: finalConfig.provider,
    model: finalConfig.model,
  });

  // Estimate input tokens
  const estimatedInputTokens = Math.ceil((systemPrompt.length + userPrompt.length) / 4);
  
  // Safety check: Input too large
  if (estimatedInputTokens > LLM_SAFETY_LIMITS.maxInputTokens) {
    log.error({ estimatedInputTokens }, 'Input exceeds token limit');
    throw new LLMError('Input text is too long for processing', LLM_ERROR_CODES.API_ERROR);
  }

  log.info({ estimatedInputTokens }, 'Starting LLM call');
  const startTime = Date.now();

  try {
    if (finalConfig.provider === 'openai') {
      return await callOpenAI(systemPrompt, userPrompt, finalConfig, correlationId);
    } else {
      return await callGemini(systemPrompt, userPrompt, finalConfig, correlationId);
    }
  } catch (error) {
    const responseTime = Date.now() - startTime;
    log.error({ error, responseTime }, 'LLM call failed');

    if (error instanceof LLMError) {
      throw error;
    }

    // Wrap unknown errors
    throw new LLMError(
      error instanceof Error ? error.message : 'Unknown LLM error',
      LLM_ERROR_CODES.API_ERROR
    );
  }
}

// ===========================================
// OpenAI Implementation
// ===========================================

async function callOpenAI(
  systemPrompt: string,
  userPrompt: string,
  config: LLMConfig,
  correlationId: string
): Promise<LLMResponse> {
  const client = getOpenAIClient();
  const log = logger.child({
    module: 'ai',
    action: 'OPENAI_CALL',
    correlationId,
    model: config.model,
  });

  const startTime = Date.now();

  try {
    const response = await client.chat.completions.create({
      model: config.model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: config.temperature,
      max_tokens: config.maxTokens,
      response_format: { type: 'json_object' },
    });

    const responseTime = Date.now() - startTime;
    const content = response.choices[0]?.message?.content;
    const finishReason = response.choices[0]?.finish_reason || 'unknown';

    if (!content) {
      log.error('Empty response from OpenAI');
      throw new LLMError('No content in response', LLM_ERROR_CODES.INVALID_RESPONSE);
    }

    // Check for content filtering
    if (finishReason === 'content_filter') {
      log.warn('Response was filtered by content policy');
      throw new LLMError('Response was filtered', LLM_ERROR_CODES.CONTENT_FILTERED);
    }

    const tokensUsed = (response.usage?.prompt_tokens || 0) + (response.usage?.completion_tokens || 0);

    log.info(
      {
        tokensUsed,
        promptTokens: response.usage?.prompt_tokens,
        completionTokens: response.usage?.completion_tokens,
        responseTime,
        finishReason,
      },
      'OpenAI call completed'
    );

    return {
      content,
      tokensUsed,
      model: config.model,
      finishReason,
      responseTime,
    };
  } catch (error) {
    const responseTime = Date.now() - startTime;

    // Handle specific OpenAI errors
    if (error instanceof OpenAI.APIError) {
      log.error({ status: error.status, code: error.code, responseTime }, 'OpenAI API error');

      if (error.status === 429) {
        throw new LLMError('Rate limited, please try again later', LLM_ERROR_CODES.RATE_LIMITED, true);
      }

      if (error.status === 503 || error.status === 500) {
        throw new LLMError('AI service temporarily unavailable', LLM_ERROR_CODES.PROVIDER_UNAVAILABLE, true);
      }

      throw new LLMError(error.message, LLM_ERROR_CODES.API_ERROR);
    }

    throw error;
  }
}

// ===========================================
// Gemini Implementation
// ===========================================

async function callGemini(
  systemPrompt: string,
  userPrompt: string,
  config: LLMConfig,
  correlationId: string
): Promise<LLMResponse> {
  const client = getGeminiClient();
  const log = logger.child({
    module: 'ai',
    action: 'GEMINI_CALL',
    correlationId,
    model: config.model,
  });

  const startTime = Date.now();

  try {
    const model = client.getGenerativeModel({
      model: config.model,
      generationConfig: {
        temperature: config.temperature,
        maxOutputTokens: config.maxTokens,
      },
    });

    // Combine system and user prompts for Gemini
    const combinedPrompt = `${systemPrompt}\n\n${userPrompt}`;
    
    const result = await model.generateContent(combinedPrompt);
    const response = result.response;
    const responseTime = Date.now() - startTime;
    
    const content = response.text();
    const finishReason = response.candidates?.[0]?.finishReason || 'STOP';

    if (!content) {
      log.error({}, 'Empty response from Gemini');
      throw new LLMError('No content in response', LLM_ERROR_CODES.INVALID_RESPONSE);
    }

    // Check for content filtering
    if (finishReason === 'SAFETY') {
      log.warn({}, 'Response was filtered by safety settings');
      throw new LLMError('Response was filtered', LLM_ERROR_CODES.CONTENT_FILTERED);
    }

    // Estimate tokens (approximate based on character count)
    const tokensUsed = Math.ceil((combinedPrompt.length + content.length) / 4);

    log.info(
      {
        tokensUsed,
        responseTime,
        finishReason,
      },
      'Gemini call completed'
    );

    return {
      content,
      tokensUsed,
      model: config.model,
      finishReason,
      responseTime,
    };
  } catch (error) {
    const responseTime = Date.now() - startTime;
    
    if (error instanceof LLMError) {
      throw error;
    }

    // Handle Gemini-specific errors
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    log.error({ error: errorMessage, responseTime }, 'Gemini API error');

    if (errorMessage.includes('429') || errorMessage.includes('quota')) {
      throw new LLMError('Rate limited, please try again later', LLM_ERROR_CODES.RATE_LIMITED, true);
    }

    if (errorMessage.includes('503') || errorMessage.includes('unavailable')) {
      throw new LLMError('AI service temporarily unavailable', LLM_ERROR_CODES.PROVIDER_UNAVAILABLE, true);
    }

    throw new LLMError(errorMessage, LLM_ERROR_CODES.API_ERROR);
  }
}

// ===========================================
// Custom Error Class
// ===========================================

export class LLMError extends Error {
  code: string;
  retryable: boolean;

  constructor(message: string, code: string, retryable = false) {
    super(message);
    this.name = 'LLMError';
    this.code = code;
    this.retryable = retryable;
  }
}

// ===========================================
// Utility Functions
// ===========================================

/**
 * Check if LLM service is available
 */
export async function checkLLMHealth(): Promise<boolean> {
  try {
    // Check Gemini (default provider)
    const client = getGeminiClient();
    const model = client.getGenerativeModel({ model: DEFAULT_LLM_CONFIG.model });
    // Simple call to verify connectivity
    await model.generateContent('Hello');
    return true;
  } catch {
    return false;
  }
}

/**
 * Get configured model name
 */
export function getConfiguredModel(): string {
  return process.env.AI_MODEL || DEFAULT_LLM_CONFIG.model;
}
