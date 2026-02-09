// ===========================================
// GST Return Module - Status Machine
// ===========================================
// Enforces valid status transitions
// Status transitions are IMMUTABLE once filed
// ===========================================

import type { GSTReturnStatus } from './gst-return.types';
import { InvalidStatusTransitionError } from './gst-return.types';

// ===========================================
// Allowed Transitions (Immutable)
// ===========================================

/**
 * GST Return Status State Machine
 * 
 * DRAFT → PREPARED → FILED
 * 
 * Rules:
 * - Status can only move forward, never backward
 * - FILED is a terminal state (no further transitions)
 * - Each transition is logged for audit
 */
const ALLOWED_TRANSITIONS: Record<GSTReturnStatus, GSTReturnStatus[]> = {
  DRAFT: ['PREPARED'],
  PREPARED: ['FILED'],
  FILED: [], // Terminal state - no further transitions allowed
};

// ===========================================
// Transition Validation
// ===========================================

/**
 * Check if a status transition is valid
 */
export function isValidTransition(
  from: GSTReturnStatus,
  to: GSTReturnStatus
): boolean {
  const allowedTargets = ALLOWED_TRANSITIONS[from];
  return allowedTargets.includes(to);
}

/**
 * Validate and enforce a status transition
 * Throws if transition is invalid
 */
export function validateTransition(
  from: GSTReturnStatus,
  to: GSTReturnStatus
): void {
  if (!isValidTransition(from, to)) {
    throw new InvalidStatusTransitionError(from, to);
  }
}

/**
 * Get allowed next statuses from current status
 */
export function getAllowedNextStatuses(
  current: GSTReturnStatus
): GSTReturnStatus[] {
  return ALLOWED_TRANSITIONS[current];
}

/**
 * Check if return can be edited
 * Only DRAFT returns can have their data modified
 */
export function canEditReturnData(status: GSTReturnStatus): boolean {
  return status === 'DRAFT';
}

/**
 * Check if return can be deleted based on status
 * Only DRAFT returns can be deleted (soft delete)
 */
export function canDeleteReturnByStatus(status: GSTReturnStatus): boolean {
  return status === 'DRAFT';
}

/**
 * Check if return is in terminal state
 */
export function isTerminalState(status: GSTReturnStatus): boolean {
  return ALLOWED_TRANSITIONS[status].length === 0;
}

/**
 * Check if proof is required for transition
 * Proof is required when marking as FILED
 */
export function requiresProofForTransition(
  _from: GSTReturnStatus,
  to: GSTReturnStatus
): boolean {
  return to === 'FILED';
}

// ===========================================
// Status Display Helpers
// ===========================================

export const STATUS_LABELS: Record<GSTReturnStatus, string> = {
  DRAFT: 'Draft',
  PREPARED: 'Prepared',
  FILED: 'Filed',
};

export const STATUS_DESCRIPTIONS: Record<GSTReturnStatus, string> = {
  DRAFT: 'Return created, data being collected',
  PREPARED: 'Return prepared, ready for filing on GST portal',
  FILED: 'Filed on GST portal with proof',
};
