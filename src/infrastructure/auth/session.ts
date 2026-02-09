// ===========================================
// Infrastructure - Session Management
// ===========================================
// Firm-scoped session context
// ===========================================

import { getServerSession as getNextAuthSession } from 'next-auth';
import { headers } from 'next/headers';
import { authOptions } from '@/lib/auth';
import { logger } from '@/infrastructure/logging/logger';
import type { SessionContext, AuthenticatedSession, FirmRole } from '@/domain/identity/identity.types';

/**
 * Get correlation ID from request headers
 */
export function getCorrelationId(): string {
  try {
    const headersList = headers();
    return headersList.get('x-correlation-id') || generateCorrelationId();
  } catch {
    return generateCorrelationId();
  }
}

/**
 * Generate a new correlation ID
 */
export function generateCorrelationId(): string {
  return `req-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Get the current session context
 * Returns null if not authenticated
 */
export async function getSessionContext(): Promise<SessionContext | null> {
  const correlationId = getCorrelationId();
  const log = logger.child({ module: 'session', correlationId });

  try {
    const session = await getNextAuthSession(authOptions);

    if (!session?.user) {
      log.debug('No session found');
      return null;
    }

    return {
      userId: session.user.id,
      firmId: session.user.firmId,
      role: session.user.firmRole as FirmRole | null,
      correlationId,
    };
  } catch (error) {
    log.error({ error }, 'Failed to get session');
    return null;
  }
}

/**
 * Get authenticated session with firm context
 * Throws if not authenticated or no firm associated
 */
export async function requireAuthenticatedSession(): Promise<AuthenticatedSession> {
  const context = await getSessionContext();

  if (!context) {
    throw new Error('Authentication required');
  }

  if (!context.firmId || !context.role) {
    throw new Error('Firm association required');
  }

  return context as AuthenticatedSession;
}

/**
 * Get authenticated session (may not have firm)
 * Throws if not authenticated
 */
export async function requireAuthentication(): Promise<SessionContext> {
  const context = await getSessionContext();

  if (!context) {
    throw new Error('Authentication required');
  }

  return context;
}

/**
 * Check if user has access to a specific firm
 */
export async function hasAccessToFirm(firmId: string): Promise<boolean> {
  const context = await getSessionContext();
  
  if (!context) {
    return false;
  }

  return context.firmId === firmId;
}

/**
 * Create a session-aware logger
 */
export function createSessionLogger(baseModule: string) {
  const correlationId = getCorrelationId();
  return logger.child({ module: baseModule, correlationId });
}
