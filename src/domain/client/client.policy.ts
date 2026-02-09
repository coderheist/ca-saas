// ===========================================
// Client Module - Role Policy
// ===========================================
// Authorization rules for client management
// ===========================================

import type { FirmRole } from '@/domain/identity/identity.types';
import { UnauthorizedClientAccessError } from './client.types';

// ===========================================
// Permission Checks
// ===========================================

/**
 * Check if role can create clients
 * Only CA_OWNER and CA_PARTNER can create clients
 */
export function canCreateClient(role: FirmRole): boolean {
  return role === 'CA_OWNER' || role === 'CA_PARTNER';
}

/**
 * Check if role can update clients
 * Only CA_OWNER and CA_PARTNER can update clients
 */
export function canUpdateClient(role: FirmRole): boolean {
  return role === 'CA_OWNER' || role === 'CA_PARTNER';
}

/**
 * Check if role can delete (soft delete) clients
 * Only CA_OWNER can delete clients
 */
export function canDeleteClient(role: FirmRole): boolean {
  return role === 'CA_OWNER';
}

/**
 * Check if role can assign staff to clients
 * Only CA_OWNER and CA_PARTNER can assign staff
 */
export function canAssignStaff(role: FirmRole): boolean {
  return role === 'CA_OWNER' || role === 'CA_PARTNER';
}

/**
 * Check if role can view all clients in firm
 * CA_OWNER and CA_PARTNER can view all clients
 * CA_STAFF can only view assigned clients
 */
export function canViewAllClients(role: FirmRole): boolean {
  return role === 'CA_OWNER' || role === 'CA_PARTNER';
}

/**
 * Check if user is a staff member (limited access)
 */
export function isStaffRole(role: FirmRole): boolean {
  return role === 'CA_STAFF';
}

/**
 * Check if role is a business client (portal access only)
 */
export function isBusinessClient(role: FirmRole): boolean {
  return role === 'BUSINESS_CLIENT';
}

// ===========================================
// Policy Enforcement
// ===========================================

/**
 * Enforce create client permission
 */
export function enforceCanCreateClient(role: FirmRole): void {
  if (!canCreateClient(role)) {
    throw new UnauthorizedClientAccessError();
  }
}

/**
 * Enforce update client permission
 */
export function enforceCanUpdateClient(role: FirmRole): void {
  if (!canUpdateClient(role)) {
    throw new UnauthorizedClientAccessError();
  }
}

/**
 * Enforce delete client permission
 */
export function enforceCanDeleteClient(role: FirmRole): void {
  if (!canDeleteClient(role)) {
    throw new UnauthorizedClientAccessError();
  }
}

/**
 * Enforce assign staff permission
 */
export function enforceCanAssignStaff(role: FirmRole): void {
  if (!canAssignStaff(role)) {
    throw new UnauthorizedClientAccessError();
  }
}
