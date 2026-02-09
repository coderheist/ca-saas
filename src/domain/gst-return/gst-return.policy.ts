// ===========================================
// GST Return Module - Role Policy
// ===========================================
// Authorization rules for GST returns
// ===========================================

import type { FirmRole } from '@/domain/identity/identity.types';
import { UnauthorizedReturnAccessError } from './gst-return.types';

// ===========================================
// Permission Checks
// ===========================================

/**
 * Check if role can create GST returns
 */
export function canCreateReturn(role: FirmRole): boolean {
  return role === 'CA_OWNER' || role === 'CA_PARTNER' || role === 'CA_STAFF';
}

/**
 * Check if role can update return status
 */
export function canUpdateReturnStatus(role: FirmRole): boolean {
  return role === 'CA_OWNER' || role === 'CA_PARTNER' || role === 'CA_STAFF';
}

/**
 * Check if role can upload proof
 */
export function canUploadProof(role: FirmRole): boolean {
  return role === 'CA_OWNER' || role === 'CA_PARTNER' || role === 'CA_STAFF';
}

/**
 * Check if role can view all returns
 * Staff can only see returns for assigned clients
 */
export function canViewAllReturns(role: FirmRole): boolean {
  return role === 'CA_OWNER' || role === 'CA_PARTNER';
}

/**
 * Check if role can delete returns (soft delete)
 */
export function canDeleteReturn(role: FirmRole): boolean {
  return role === 'CA_OWNER' || role === 'CA_PARTNER';
}

/**
 * Check if role is staff (limited access)
 */
export function isStaffRole(role: FirmRole): boolean {
  return role === 'CA_STAFF';
}

/**
 * Check if role is business client (view-only)
 */
export function isBusinessClient(role: FirmRole): boolean {
  return role === 'BUSINESS_CLIENT';
}

// ===========================================
// Policy Enforcement
// ===========================================

/**
 * Enforce create return permission
 */
export function enforceCanCreateReturn(role: FirmRole): void {
  if (!canCreateReturn(role)) {
    throw new UnauthorizedReturnAccessError();
  }
}

/**
 * Enforce update status permission
 */
export function enforceCanUpdateStatus(role: FirmRole): void {
  if (!canUpdateReturnStatus(role)) {
    throw new UnauthorizedReturnAccessError();
  }
}

/**
 * Enforce upload proof permission
 */
export function enforceCanUploadProof(role: FirmRole): void {
  if (!canUploadProof(role)) {
    throw new UnauthorizedReturnAccessError();
  }
}

/**
 * Enforce delete return permission
 */
export function enforceCanDeleteReturn(role: FirmRole): void {
  if (!canDeleteReturn(role)) {
    throw new UnauthorizedReturnAccessError();
  }
}
