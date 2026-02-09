// ===========================================
// Infrastructure - Rate Limiting
// ===========================================
// Per-firm and per-user rate limiting
// Protects AI endpoints, uploads, and billing
// ===========================================

import { NextResponse } from 'next/server';
import { logger } from '@/infrastructure/logging/logger';
import { auditSecurityEvent } from '@/domain/audit';

// ===========================================
// Rate Limit Types
// ===========================================

export interface RateLimitConfig {
  /** Max requests allowed in the window */
  maxRequests: number;
  /** Window size in seconds */
  windowSeconds: number;
  /** Optional: Different limits per plan */
  planLimits?: {
    FREE: number;
    STARTER: number;
    PROFESSIONAL: number;
    ENTERPRISE: number;
  };
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
  retryAfter?: number;
}

export interface RateLimitState {
  count: number;
  windowStart: number;
}

// ===========================================
// In-Memory Store
// ===========================================
// For MVP - replace with Redis in production

const rateLimitStore = new Map<string, RateLimitState>();

// Cleanup old entries every 5 minutes
setInterval(() => {
  const now = Date.now();
  const entries = Array.from(rateLimitStore.entries());
  for (const [key, state] of entries) {
    // Remove entries older than 1 hour
    if (now - state.windowStart > 60 * 60 * 1000) {
      rateLimitStore.delete(key);
    }
  }
}, 5 * 60 * 1000);

// ===========================================
// Rate Limit Configurations
// ===========================================

export const RATE_LIMITS = {
  // AI endpoints - expensive, limit heavily
  AI_NOTICE_SUMMARY: {
    maxRequests: 10,
    windowSeconds: 60, // 10 per minute
    planLimits: {
      FREE: 5,
      STARTER: 10,
      PROFESSIONAL: 25,
      ENTERPRISE: 100,
    },
  },
  AI_DOCUMENT_EXTRACT: {
    maxRequests: 20,
    windowSeconds: 60, // 20 per minute
    planLimits: {
      FREE: 5,
      STARTER: 20,
      PROFESSIONAL: 50,
      ENTERPRISE: 200,
    },
  },

  // File uploads
  FILE_UPLOAD: {
    maxRequests: 50,
    windowSeconds: 60, // 50 per minute
    planLimits: {
      FREE: 10,
      STARTER: 50,
      PROFESSIONAL: 100,
      ENTERPRISE: 500,
    },
  },

  // Billing operations - very sensitive
  BILLING_OPERATION: {
    maxRequests: 5,
    windowSeconds: 60, // 5 per minute
  },

  // API general - per endpoint
  API_GENERAL: {
    maxRequests: 100,
    windowSeconds: 60, // 100 per minute
    planLimits: {
      FREE: 60,
      STARTER: 100,
      PROFESSIONAL: 300,
      ENTERPRISE: 1000,
    },
  },

  // Login attempts - prevent brute force
  LOGIN_ATTEMPT: {
    maxRequests: 5,
    windowSeconds: 300, // 5 per 5 minutes
  },

  // Password reset
  PASSWORD_RESET: {
    maxRequests: 3,
    windowSeconds: 3600, // 3 per hour
  },

  // Export operations
  DATA_EXPORT: {
    maxRequests: 10,
    windowSeconds: 3600, // 10 per hour
    planLimits: {
      FREE: 2,
      STARTER: 10,
      PROFESSIONAL: 50,
      ENTERPRISE: 200,
    },
  },

  // Webhook retries
  WEBHOOK_SEND: {
    maxRequests: 100,
    windowSeconds: 60, // 100 per minute
  },

  // Cron job triggers
  CRON_TRIGGER: {
    maxRequests: 10,
    windowSeconds: 3600, // 10 per hour (manual triggers)
  },
} as const;

export type RateLimitType = keyof typeof RATE_LIMITS;

// ===========================================
// Core Rate Limiting Functions
// ===========================================

/**
 * Check rate limit for a given key
 */
export function checkRateLimit(
  key: string,
  config: RateLimitConfig
): RateLimitResult {
  const now = Date.now();
  const windowMs = config.windowSeconds * 1000;
  
  const state = rateLimitStore.get(key);
  
  // No existing state or window expired
  if (!state || now - state.windowStart >= windowMs) {
    rateLimitStore.set(key, {
      count: 1,
      windowStart: now,
    });
    
    return {
      allowed: true,
      remaining: config.maxRequests - 1,
      resetAt: new Date(now + windowMs),
    };
  }
  
  // Window still active
  if (state.count >= config.maxRequests) {
    const resetAt = state.windowStart + windowMs;
    return {
      allowed: false,
      remaining: 0,
      resetAt: new Date(resetAt),
      retryAfter: Math.ceil((resetAt - now) / 1000),
    };
  }
  
  // Increment counter
  state.count++;
  rateLimitStore.set(key, state);
  
  return {
    allowed: true,
    remaining: config.maxRequests - state.count,
    resetAt: new Date(state.windowStart + windowMs),
  };
}

/**
 * Check rate limit for a firm
 */
export function checkFirmRateLimit(
  firmId: string,
  limitType: RateLimitType,
  plan?: 'FREE' | 'STARTER' | 'PROFESSIONAL' | 'ENTERPRISE'
): RateLimitResult {
  const config = RATE_LIMITS[limitType];
  const configWithPlanLimits = config as { 
    maxRequests: number; 
    windowSeconds: number; 
    planLimits?: Record<string, number>;
  };
  const effectiveLimit = plan && configWithPlanLimits.planLimits 
    ? configWithPlanLimits.planLimits[plan] 
    : configWithPlanLimits.maxRequests;
  
  const key = `firm:${firmId}:${limitType}`;
  
  return checkRateLimit(key, {
    maxRequests: effectiveLimit,
    windowSeconds: configWithPlanLimits.windowSeconds,
  });
}

/**
 * Check rate limit for a user
 */
export function checkUserRateLimit(
  userId: string,
  limitType: RateLimitType
): RateLimitResult {
  const config = RATE_LIMITS[limitType];
  const key = `user:${userId}:${limitType}`;
  
  return checkRateLimit(key, config);
}

/**
 * Check rate limit by IP address (for login/auth endpoints)
 */
export function checkIpRateLimit(
  ipAddress: string,
  limitType: RateLimitType
): RateLimitResult {
  const config = RATE_LIMITS[limitType];
  const key = `ip:${ipAddress}:${limitType}`;
  
  return checkRateLimit(key, config);
}

// ===========================================
// Middleware Helpers
// ===========================================

/**
 * Create rate limit exceeded response
 */
export function createRateLimitResponse(
  result: RateLimitResult,
  correlationId: string
): NextResponse {
  const response = NextResponse.json(
    {
      error: 'Rate limit exceeded',
      code: 'RATE_LIMIT_EXCEEDED',
      retryAfter: result.retryAfter,
      resetAt: result.resetAt.toISOString(),
      correlationId,
    },
    { status: 429 }
  );
  
  // Add standard rate limit headers
  response.headers.set('X-RateLimit-Remaining', '0');
  response.headers.set('X-RateLimit-Reset', Math.floor(result.resetAt.getTime() / 1000).toString());
  if (result.retryAfter) {
    response.headers.set('Retry-After', result.retryAfter.toString());
  }
  
  return response;
}

/**
 * Add rate limit headers to a response
 */
export function addRateLimitHeaders(
  response: NextResponse,
  result: RateLimitResult
): NextResponse {
  response.headers.set('X-RateLimit-Remaining', result.remaining.toString());
  response.headers.set('X-RateLimit-Reset', Math.floor(result.resetAt.getTime() / 1000).toString());
  return response;
}

// ===========================================
// Rate Limit Middleware Factory
// ===========================================

/**
 * Create a rate limit checker for an API route
 */
export function createRateLimiter(limitType: RateLimitType) {
  return async function rateLimiter(
    firmId: string,
    userId: string,
    plan: 'FREE' | 'STARTER' | 'PROFESSIONAL' | 'ENTERPRISE' = 'FREE',
    correlationId: string
  ): Promise<{ allowed: boolean; response?: NextResponse; result: RateLimitResult }> {
    const log = logger.child({
      module: 'security',
      action: 'RATE_LIMIT_CHECK',
      correlationId,
      firmId,
      userId,
      limitType,
    });

    const result = checkFirmRateLimit(firmId, limitType, plan);

    if (!result.allowed) {
      log.warn(
        {
          remaining: result.remaining,
          resetAt: result.resetAt,
          retryAfter: result.retryAfter,
        },
        'Rate limit exceeded'
      );

      // Audit the rate limit hit
      await auditSecurityEvent(
        firmId,
        userId,
        'RATE_LIMIT_HIT',
        correlationId,
        {
          limitType,
          plan,
          retryAfter: result.retryAfter,
        }
      );

      return {
        allowed: false,
        response: createRateLimitResponse(result, correlationId),
        result,
      };
    }

    return { allowed: true, result };
  };
}

// ===========================================
// Pre-configured Rate Limiters
// ===========================================

export const rateLimiters = {
  ai: createRateLimiter('AI_NOTICE_SUMMARY'),
  aiDocument: createRateLimiter('AI_DOCUMENT_EXTRACT'),
  upload: createRateLimiter('FILE_UPLOAD'),
  billing: createRateLimiter('BILLING_OPERATION'),
  api: createRateLimiter('API_GENERAL'),
  export: createRateLimiter('DATA_EXPORT'),
};

// ===========================================
// Manual Rate Limit Management
// ===========================================

/**
 * Reset rate limit for a key (admin function)
 */
export function resetRateLimit(key: string): void {
  rateLimitStore.delete(key);
}

/**
 * Reset all rate limits for a firm
 */
export function resetFirmRateLimits(firmId: string): void {
  const keys = Array.from(rateLimitStore.keys());
  for (const key of keys) {
    if (key.startsWith(`firm:${firmId}:`)) {
      rateLimitStore.delete(key);
    }
  }
}

/**
 * Get current rate limit status (for debugging/admin)
 */
export function getRateLimitStatus(key: string): RateLimitState | undefined {
  return rateLimitStore.get(key);
}

/**
 * Get all active rate limits for a firm
 */
export function getFirmRateLimitStatus(firmId: string): Map<string, RateLimitState> {
  const result = new Map<string, RateLimitState>();
  const entries = Array.from(rateLimitStore.entries());
  
  for (const [key, state] of entries) {
    if (key.startsWith(`firm:${firmId}:`)) {
      result.set(key, state);
    }
  }
  
  return result;
}
