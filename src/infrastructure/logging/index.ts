// ===========================================
// Infrastructure - Logging Module
// ===========================================
// Centralized logging exports
// ===========================================

export { logger, type Logger, type LogContext, type LogLevel } from './logger';

export {
  // Types
  type CorrelationContext,
  type RequestMetadata,
  
  // ID Generation
  generateCorrelationId,
  generateTraceId,
  generateSpanId,
  
  // Request Extraction
  extractCorrelationId,
  extractIpAddress,
  extractUserAgent,
  createCorrelationContext,
  extractRequestMetadata,
  
  // Logger Integration
  createCorrelatedLogger,
  createRequestLogger,
  
  // Response Headers
  getCorrelationHeaders,
  addCorrelationHeaders,
  
  // Performance
  getDuration,
  logRequestCompletion,
  
  // Error Context
  createErrorContext,
  
  // Job Context
  createJobContext,
  createCronContext,
  createWebhookContext,
} from './correlation';
