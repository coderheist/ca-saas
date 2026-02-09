// ===========================================
// Infrastructure - Firm Isolation
// ===========================================
// Enforces multi-tenant data isolation
// CRITICAL: firmId is NEVER accepted from client
// ===========================================

import { NextResponse } from 'next/server';
import { logger } from '@/infrastructure/logging/logger';
import { auditSecurityEvent } from '@/domain/audit';

// ===========================================
// Core Isolation Types
// ===========================================

export interface IsolationContext {
  firmId: string;
  userId: string;
  role: string;
  correlationId: string;
}

export interface IsolatedQuery {
  where: { firmId: string; [key: string]: unknown };
  [key: string]: unknown;
}

// ===========================================
// Query Enforcement
// ===========================================

/**
 * Ensure a query includes firm isolation
 * CRITICAL: Always use this before database queries
 */
export function withFirmIsolation<T extends { where?: Record<string, unknown> }>(
  query: T,
  firmId: string
): T & { where: { firmId: string } } {
  return {
    ...query,
    where: {
      ...query.where,
      firmId, // Always override/ensure firmId
    },
  };
}

/**
 * Create an isolated where clause
 */
export function isolatedWhere(
  firmId: string,
  additionalFilters?: Record<string, unknown>
): { firmId: string; [key: string]: unknown } {
  return {
    firmId,
    ...additionalFilters,
  };
}

/**
 * Validate that a record belongs to a firm
 */
export function validateFirmOwnership(
  record: { firmId: string } | null,
  expectedFirmId: string,
  correlationId: string
): boolean {
  const log = logger.child({
    module: 'security',
    action: 'VALIDATE_FIRM_OWNERSHIP',
    correlationId,
  });

  if (!record) {
    log.debug('Record not found');
    return false;
  }

  if (record.firmId !== expectedFirmId) {
    log.error(
      { recordFirmId: record.firmId, expectedFirmId },
      'CRITICAL: Firm isolation violation detected'
    );
    return false;
  }

  return true;
}

// ===========================================
// Middleware Helpers
// ===========================================

/**
 * Extract and validate firm context from session
 * NEVER accept firmId from request body or query params
 */
export function extractFirmContext(
  auth: { firmId?: string; userId?: string; role?: string } | null,
  correlationId: string
): IsolationContext | null {
  const log = logger.child({
    module: 'security',
    action: 'EXTRACT_FIRM_CONTEXT',
    correlationId,
  });

  if (!auth?.firmId || !auth?.userId) {
    log.warn('Missing firm or user context');
    return null;
  }

  return {
    firmId: auth.firmId,
    userId: auth.userId,
    role: auth.role || 'CA_STAFF',
    correlationId,
  };
}

/**
 * Create unauthorized response for isolation violations
 */
export function createIsolationViolationResponse(
  correlationId: string
): NextResponse {
  return NextResponse.json(
    {
      error: 'Access denied',
      code: 'ISOLATION_VIOLATION',
      correlationId,
    },
    { status: 403 }
  );
}

// ===========================================
// Audit Integration
// ===========================================

/**
 * Log and audit a firm isolation violation
 * CRITICAL: This should never happen in production
 */
export async function reportIsolationViolation(
  attemptedFirmId: string,
  actualFirmId: string,
  userId: string,
  action: string,
  correlationId: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  const log = logger.child({
    module: 'security',
    action: 'ISOLATION_VIOLATION',
    correlationId,
  });

  log.error(
    {
      attemptedFirmId,
      actualFirmId,
      userId,
      action,
    },
    'CRITICAL: Firm isolation violation attempted'
  );

  // Record in audit log
  await auditSecurityEvent(
    actualFirmId,
    userId,
    'SUSPICIOUS_ACTIVITY',
    correlationId,
    {
      type: 'ISOLATION_VIOLATION',
      attemptedFirmId,
      action,
      ...metadata,
    }
  );
}

// ===========================================
// Data Access Patterns
// ===========================================

/**
 * Create a standardized find query with isolation
 */
export function createFindQuery(
  firmId: string,
  options: {
    select?: Record<string, boolean>;
    include?: Record<string, unknown>;
    orderBy?: Record<string, 'asc' | 'desc'>;
    take?: number;
    skip?: number;
    additionalWhere?: Record<string, unknown>;
  } = {}
): Record<string, unknown> {
  const query: Record<string, unknown> = {
    where: isolatedWhere(firmId, options.additionalWhere),
  };

  if (options.select) query.select = options.select;
  if (options.include) query.include = options.include;
  if (options.orderBy) query.orderBy = options.orderBy;
  if (options.take) query.take = options.take;
  if (options.skip) query.skip = options.skip;

  return query;
}

/**
 * Create a standardized update query with isolation
 */
export function createUpdateQuery(
  firmId: string,
  id: string,
  data: Record<string, unknown>
): Record<string, unknown> {
  return {
    where: {
      id,
      firmId, // Always include firmId in update conditions
    },
    data,
  };
}

/**
 * Create a standardized delete query with isolation
 * Note: We use soft deletes, so this sets deletedAt
 */
export function createSoftDeleteQuery(
  firmId: string,
  id: string
): Record<string, unknown> {
  return {
    where: {
      id,
      firmId,
    },
    data: {
      deletedAt: new Date(),
    },
  };
}

// ===========================================
// Validation Utilities
// ===========================================

/**
 * Check if a request is attempting cross-firm access
 */
export function detectCrossFirmAccess(
  requestBody: unknown,
  sessionFirmId: string
): { detected: boolean; attemptedFirmId?: string } {
  if (!requestBody || typeof requestBody !== 'object') {
    return { detected: false };
  }

  const body = requestBody as Record<string, unknown>;

  // Check common field names that might contain firmId
  const suspiciousFields = ['firmId', 'firm_id', 'tenantId', 'tenant_id'];
  
  for (const field of suspiciousFields) {
    if (field in body && body[field] !== sessionFirmId) {
      return {
        detected: true,
        attemptedFirmId: String(body[field]),
      };
    }
  }

  return { detected: false };
}

/**
 * Sanitize request body by removing firmId fields
 * Always derive firmId from session
 */
export function sanitizeRequestBody(
  body: Record<string, unknown>
): Record<string, unknown> {
  const sanitized = { ...body };
  
  // Remove any firmId fields - these must come from session
  delete sanitized.firmId;
  delete sanitized.firm_id;
  delete sanitized.tenantId;
  delete sanitized.tenant_id;
  
  return sanitized;
}

// ===========================================
// Constants
// ===========================================

/**
 * Tables that require firm isolation
 * Note: Some system tables don't have firmId
 */
export const ISOLATED_TABLES = [
  'Client',
  'ComplianceTask',
  'GSTReturn',
  'GSTReconciliation',
  'GSTReconciliationRun',
  'Notice',
  'Document',
  'FirmMember',
  'AILog',
  'ActivityLog',
  'CommunicationLog',
  'CommunicationSettings',
  'Subscription',
  'Payment',
  'UsageMetric',
  'AuditLog',
];

/**
 * Check if a table requires firm isolation
 */
export function requiresFirmIsolation(tableName: string): boolean {
  return ISOLATED_TABLES.includes(tableName);
}
