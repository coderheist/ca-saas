// ===========================================
// Infrastructure - Correlation Tracking
// ===========================================
// Request correlation and distributed tracing
// Every request gets a unique ID for debugging
// ===========================================

import { NextRequest } from 'next/server';
import { logger } from './logger';

// ===========================================
// Correlation Types
// ===========================================

export interface CorrelationContext {
  correlationId: string;
  requestId: string;
  parentId?: string;
  traceId?: string;
  spanId?: string;
  startTime: number;
}

export interface RequestMetadata {
  method: string;
  url: string;
  userAgent?: string;
  ipAddress?: string;
  referer?: string;
}

// ===========================================
// Correlation ID Generation
// ===========================================

/**
 * Generate a unique correlation ID
 * Format: prefix-timestamp-random
 */
export function generateCorrelationId(prefix: string = 'req'): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 10);
  return `${prefix}-${timestamp}-${random}`;
}

/**
 * Generate a trace ID for distributed tracing
 */
export function generateTraceId(): string {
  return generateCorrelationId('trace');
}

/**
 * Generate a span ID
 */
export function generateSpanId(): string {
  const random = Math.random().toString(36).substring(2, 14);
  return random;
}

// ===========================================
// Request Context Extraction
// ===========================================

/**
 * Extract or generate correlation ID from request headers
 */
export function extractCorrelationId(request: NextRequest): string {
  // Check standard headers
  const fromHeader = 
    request.headers.get('x-correlation-id') ||
    request.headers.get('x-request-id') ||
    request.headers.get('traceparent')?.split('-')[1]; // W3C Trace Context
  
  return fromHeader || generateCorrelationId();
}

/**
 * Extract client IP address from request
 */
export function extractIpAddress(request: NextRequest): string {
  // Check various headers (in order of preference)
  const xForwardedFor = request.headers.get('x-forwarded-for');
  if (xForwardedFor) {
    // Take the first IP in the chain
    return xForwardedFor.split(',')[0].trim();
  }
  
  const xRealIp = request.headers.get('x-real-ip');
  if (xRealIp) {
    return xRealIp;
  }
  
  const cfConnectingIp = request.headers.get('cf-connecting-ip');
  if (cfConnectingIp) {
    return cfConnectingIp; // Cloudflare
  }
  
  // For local development
  return '127.0.0.1';
}

/**
 * Extract user agent from request
 */
export function extractUserAgent(request: NextRequest): string {
  return request.headers.get('user-agent') || 'unknown';
}

/**
 * Create full correlation context from request
 */
export function createCorrelationContext(request: NextRequest): CorrelationContext {
  const correlationId = extractCorrelationId(request);
  
  return {
    correlationId,
    requestId: generateCorrelationId('req'),
    parentId: request.headers.get('x-parent-id') || undefined,
    traceId: request.headers.get('x-trace-id') || generateTraceId(),
    spanId: generateSpanId(),
    startTime: Date.now(),
  };
}

/**
 * Extract request metadata for logging/auditing
 */
export function extractRequestMetadata(request: NextRequest): RequestMetadata {
  return {
    method: request.method,
    url: request.url,
    userAgent: extractUserAgent(request),
    ipAddress: extractIpAddress(request),
    referer: request.headers.get('referer') || undefined,
  };
}

// ===========================================
// Logger Integration
// ===========================================

/**
 * Create a logger with correlation context
 */
export function createCorrelatedLogger(context: CorrelationContext) {
  return logger.child({
    correlationId: context.correlationId,
    requestId: context.requestId,
    traceId: context.traceId,
  });
}

/**
 * Create a logger for an API request
 */
export function createRequestLogger(
  request: NextRequest,
  module: string,
  action: string
) {
  const context = createCorrelationContext(request);
  const metadata = extractRequestMetadata(request);
  
  return {
    logger: logger.child({
      module,
      action,
      correlationId: context.correlationId,
      requestId: context.requestId,
      method: metadata.method,
      url: metadata.url,
    }),
    context,
    metadata,
  };
}

// ===========================================
// Response Headers
// ===========================================

/**
 * Headers to add to response for correlation tracking
 */
export function getCorrelationHeaders(context: CorrelationContext): Record<string, string> {
  return {
    'x-correlation-id': context.correlationId,
    'x-request-id': context.requestId,
    'x-trace-id': context.traceId || '',
  };
}

/**
 * Add correlation headers to a Headers object
 */
export function addCorrelationHeaders(
  headers: Headers,
  context: CorrelationContext
): void {
  headers.set('x-correlation-id', context.correlationId);
  headers.set('x-request-id', context.requestId);
  if (context.traceId) {
    headers.set('x-trace-id', context.traceId);
  }
}

// ===========================================
// Performance Tracking
// ===========================================

/**
 * Calculate duration from correlation context
 */
export function getDuration(context: CorrelationContext): number {
  return Date.now() - context.startTime;
}

/**
 * Log request completion with timing
 */
export function logRequestCompletion(
  log: ReturnType<typeof logger.child>,
  context: CorrelationContext,
  statusCode: number
): void {
  const duration = getDuration(context);
  
  log.info(
    {
      statusCode,
      durationMs: duration,
      correlationId: context.correlationId,
    },
    `Request completed in ${duration}ms`
  );
}

// ===========================================
// Error Context
// ===========================================

/**
 * Create error context for logging
 */
export function createErrorContext(
  error: Error,
  context: CorrelationContext
): Record<string, unknown> {
  return {
    correlationId: context.correlationId,
    requestId: context.requestId,
    error: {
      name: error.name,
      message: error.message,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
    },
  };
}

// ===========================================
// Async Context (for background jobs)
// ===========================================

/**
 * Create context for background jobs
 */
export function createJobContext(
  jobName: string,
  parentCorrelationId?: string
): CorrelationContext {
  return {
    correlationId: parentCorrelationId || generateCorrelationId('job'),
    requestId: generateCorrelationId('job-req'),
    parentId: parentCorrelationId,
    traceId: generateTraceId(),
    spanId: generateSpanId(),
    startTime: Date.now(),
  };
}

/**
 * Create context for cron jobs
 */
export function createCronContext(cronName: string): CorrelationContext {
  return {
    correlationId: generateCorrelationId('cron'),
    requestId: generateCorrelationId(`${cronName}`),
    traceId: generateTraceId(),
    spanId: generateSpanId(),
    startTime: Date.now(),
  };
}

/**
 * Create context for webhook handlers
 */
export function createWebhookContext(
  webhookType: string,
  externalId?: string
): CorrelationContext {
  return {
    correlationId: externalId || generateCorrelationId('webhook'),
    requestId: generateCorrelationId(`${webhookType}`),
    traceId: generateTraceId(),
    spanId: generateSpanId(),
    startTime: Date.now(),
  };
}
