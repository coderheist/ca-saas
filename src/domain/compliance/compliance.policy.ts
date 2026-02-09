// ===========================================
// Compliance Module - Role Policy
// ===========================================
// Authorization rules for compliance tasks
// ===========================================

import type { FirmRole } from '@/domain/identity/identity.types';
import { UnauthorizedTaskAccessError } from './compliance.types';

// ===========================================
// Permission Checks
// ===========================================

/**
 * Check if role can generate tasks
 */
export function canGenerateTasks(role: FirmRole): boolean {
  return role === 'CA_OWNER' || role === 'CA_PARTNER';
}

/**
 * Check if role can complete tasks
 */
export function canCompleteTasks(role: FirmRole): boolean {
  return role === 'CA_OWNER' || role === 'CA_PARTNER' || role === 'CA_STAFF';
}

/**
 * Check if role can override tasks
 */
export function canOverrideTasks(role: FirmRole): boolean {
  return role === 'CA_OWNER' || role === 'CA_PARTNER';
}

/**
 * Check if role can view all tasks
 * Staff can only see tasks for assigned clients
 */
export function canViewAllTasks(role: FirmRole): boolean {
  return role === 'CA_OWNER' || role === 'CA_PARTNER';
}

/**
 * Check if role is staff (limited access)
 */
export function isStaffRole(role: FirmRole): boolean {
  return role === 'CA_STAFF';
}

/**
 * Check if role is business client
 */
export function isBusinessClient(role: FirmRole): boolean {
  return role === 'BUSINESS_CLIENT';
}

// ===========================================
// Policy Enforcement
// ===========================================

/**
 * Enforce generate tasks permission
 */
export function enforceCanGenerateTasks(role: FirmRole): void {
  if (!canGenerateTasks(role)) {
    throw new UnauthorizedTaskAccessError();
  }
}

/**
 * Enforce complete task permission
 */
export function enforceCanCompleteTasks(role: FirmRole): void {
  if (!canCompleteTasks(role)) {
    throw new UnauthorizedTaskAccessError();
  }
}

/**
 * Enforce override task permission
 */
export function enforceCanOverrideTasks(role: FirmRole): void {
  if (!canOverrideTasks(role)) {
    throw new UnauthorizedTaskAccessError();
  }
}
