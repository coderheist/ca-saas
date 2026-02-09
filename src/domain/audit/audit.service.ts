// ===========================================
// Audit Domain - Service
// ===========================================
// Core audit logging functionality
// Append-only, sanitized, traceable
// ===========================================

import { prisma } from '@/lib/prisma';
import { logger } from '@/infrastructure/logging/logger';
import {
  AuditInput,
  AuditRecord,
  AuditListQuery,
  AuditListResult,
  AuditMetadata,
  PII_FIELDS,
} from './audit.types';

// Use any for models that may not exist during initial setup
const db = prisma as any;

// ===========================================
// Core Audit Functions
// ===========================================

/**
 * Record an audit event
 * This is the primary entry point for all audit logging
 */
export async function recordAudit(input: AuditInput): Promise<string | null> {
  const log = logger.child({
    module: 'audit',
    action: 'RECORD_AUDIT',
    firmId: input.firmId,
    correlationId: input.correlationId,
  });

  try {
    // Sanitize metadata before storing
    const sanitizedMetadata = input.metadata
      ? sanitizeMetadata(input.metadata)
      : null;

    // Check if model exists
    if (!db.auditLog) {
      log.warn('AuditLog model not available, skipping audit');
      return null;
    }

    // Create audit record (append-only)
    const auditRecord = await db.auditLog.create({
      data: {
        firmId: input.firmId,
        actorUserId: input.actorUserId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId || null,
        metadata: sanitizedMetadata,
        correlationId: input.correlationId,
        ipAddress: input.ipAddress || null,
        userAgent: truncateUserAgent(input.userAgent),
      },
    });

    log.debug(
      { auditId: auditRecord.id, action: input.action, entityType: input.entityType },
      'Audit recorded'
    );

    return auditRecord.id;
  } catch (error) {
    // Audit failures should not break the application
    // Log the error but don't throw
    log.error({ error, input: { ...input, metadata: '[REDACTED]' } }, 'Failed to record audit');
    return null;
  }
}

/**
 * Record audit with context from request
 */
export async function recordAuditWithContext(
  input: Omit<AuditInput, 'ipAddress' | 'userAgent'>,
  request?: Request
): Promise<string | null> {
  const ipAddress = request?.headers?.get('x-forwarded-for')?.split(',')[0]?.trim()
    || request?.headers?.get('x-real-ip')
    || null;

  const userAgent = request?.headers?.get('user-agent') || null;

  return recordAudit({
    ...input,
    ipAddress: ipAddress ?? undefined,
    userAgent: userAgent ?? undefined,
  });
}

// ===========================================
// Query Functions
// ===========================================

/**
 * List audit logs for a firm
 */
export async function listAuditLogs(query: AuditListQuery): Promise<AuditListResult> {
  const log = logger.child({
    module: 'audit',
    action: 'LIST_AUDIT_LOGS',
    firmId: query.firmId,
  });

  try {
    if (!db.auditLog) {
      return {
        logs: [],
        pagination: { total: 0, limit: query.limit || 50, offset: query.offset || 0, hasMore: false },
      };
    }

    const limit = Math.min(query.limit || 50, 100);
    const offset = query.offset || 0;

    // Build where clause
    const where: any = {
      firmId: query.firmId,
    };

    if (query.startDate || query.endDate) {
      where.createdAt = {};
      if (query.startDate) where.createdAt.gte = query.startDate;
      if (query.endDate) where.createdAt.lte = query.endDate;
    }

    if (query.action) where.action = query.action;
    if (query.entityType) where.entityType = query.entityType;
    if (query.entityId) where.entityId = query.entityId;
    if (query.actorUserId) where.actorUserId = query.actorUserId;
    if (query.correlationId) where.correlationId = query.correlationId;

    // Execute query
    const [logs, total] = await Promise.all([
      db.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
        include: {
          actorUser: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      }),
      db.auditLog.count({ where }),
    ]);

    log.info({ count: logs.length, total }, 'Audit logs listed');

    return {
      logs: logs.map(mapToAuditRecord),
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + logs.length < total,
      },
    };
  } catch (error) {
    log.error({ error }, 'Failed to list audit logs');
    throw error;
  }
}

/**
 * Get a single audit log by ID
 */
export async function getAuditLog(
  firmId: string,
  auditId: string
): Promise<AuditRecord | null> {
  if (!db.auditLog) return null;

  const log = await db.auditLog.findFirst({
    where: {
      id: auditId,
      firmId, // Enforce firm isolation
    },
    include: {
      actorUser: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  });

  return log ? mapToAuditRecord(log) : null;
}

/**
 * Get audit logs for a specific entity
 */
export async function getEntityAuditTrail(
  firmId: string,
  entityType: string,
  entityId: string
): Promise<AuditRecord[]> {
  if (!db.auditLog) return [];

  const logs = await db.auditLog.findMany({
    where: {
      firmId,
      entityType,
      entityId,
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      actorUser: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  });

  return logs.map(mapToAuditRecord);
}

/**
 * Get recent activity for a user
 */
export async function getUserActivity(
  firmId: string,
  userId: string,
  limit: number = 50
): Promise<AuditRecord[]> {
  if (!db.auditLog) return [];

  const logs = await db.auditLog.findMany({
    where: {
      firmId,
      actorUserId: userId,
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      actorUser: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  });

  return logs.map(mapToAuditRecord);
}

// ===========================================
// Helper Functions
// ===========================================

/**
 * Sanitize metadata to remove PII
 */
function sanitizeMetadata(metadata: AuditMetadata): AuditMetadata {
  const sanitized: AuditMetadata = {};

  for (const [key, value] of Object.entries(metadata)) {
    // Skip PII fields
    if (PII_FIELDS.some(pii => key.toLowerCase().includes(pii.toLowerCase()))) {
      sanitized[key] = '[REDACTED]';
      continue;
    }

    // Recursively sanitize objects
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      sanitized[key] = sanitizeMetadata(value as AuditMetadata);
    } else if (Array.isArray(value)) {
      sanitized[key] = value.map(item =>
        typeof item === 'object' ? sanitizeMetadata(item as AuditMetadata) : item
      );
    } else {
      sanitized[key] = value;
    }
  }

  return sanitized;
}

/**
 * Truncate user agent to reasonable length
 */
function truncateUserAgent(userAgent?: string): string | null {
  if (!userAgent) return null;
  return userAgent.length > 500 ? userAgent.substring(0, 500) : userAgent;
}

/**
 * Map database record to domain type
 */
function mapToAuditRecord(record: any): AuditRecord {
  return {
    id: record.id,
    firmId: record.firmId,
    actorUserId: record.actorUserId,
    action: record.action,
    entityType: record.entityType,
    entityId: record.entityId,
    metadata: record.metadata as AuditMetadata | null,
    correlationId: record.correlationId,
    ipAddress: record.ipAddress,
    userAgent: record.userAgent,
    createdAt: record.createdAt,
    actorUser: record.actorUser,
  };
}

// ===========================================
// Convenience Functions for Common Actions
// ===========================================

/**
 * Record a client action
 */
export async function auditClientAction(
  firmId: string,
  actorUserId: string,
  action: 'CLIENT_CREATED' | 'CLIENT_UPDATED' | 'CLIENT_DELETED' | 'CLIENT_RESTORED',
  clientId: string,
  correlationId: string,
  metadata?: AuditMetadata
): Promise<string | null> {
  return recordAudit({
    firmId,
    actorUserId,
    action,
    entityType: 'CLIENT',
    entityId: clientId,
    metadata,
    correlationId,
  });
}

/**
 * Record a task action
 */
export async function auditTaskAction(
  firmId: string,
  actorUserId: string,
  action: 'TASK_CREATED' | 'TASK_UPDATED' | 'TASK_COMPLETED' | 'TASK_REOPENED' | 'TASK_ASSIGNED',
  taskId: string,
  correlationId: string,
  metadata?: AuditMetadata
): Promise<string | null> {
  return recordAudit({
    firmId,
    actorUserId,
    action,
    entityType: 'COMPLIANCE_TASK',
    entityId: taskId,
    metadata,
    correlationId,
  });
}

/**
 * Record a security event
 */
export async function auditSecurityEvent(
  firmId: string,
  actorUserId: string,
  action: 'ACCESS_DENIED' | 'RATE_LIMIT_HIT' | 'SUSPICIOUS_ACTIVITY',
  correlationId: string,
  metadata?: AuditMetadata
): Promise<string | null> {
  return recordAudit({
    firmId,
    actorUserId,
    action,
    entityType: 'SYSTEM',
    metadata,
    correlationId,
  });
}
