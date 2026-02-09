// ===========================================
// Notice Module - Role Policy
// ===========================================
// Authorization rules for notice management
// ===========================================

import type { FirmRole } from '@/domain/identity/identity.types';
import { UnauthorizedNoticeAccessError } from './notice.types';

// ===========================================
// Permission Checks
// ===========================================

/**
 * Check if role can upload notices
 * CA_OWNER, CA_PARTNER, CA_STAFF can upload
 * BUSINESS_CLIENT can upload for their own records
 */
export function canUploadNotice(role: FirmRole): boolean {
  return role === 'CA_OWNER' || role === 'CA_PARTNER' || role === 'CA_STAFF' || role === 'BUSINESS_CLIENT';
}

/**
 * Check if role can view all notices in firm
 * CA_OWNER and CA_PARTNER can view all notices
 * CA_STAFF can only view notices of assigned clients
 * BUSINESS_CLIENT can only view their own notices
 */
export function canViewAllNotices(role: FirmRole): boolean {
  return role === 'CA_OWNER' || role === 'CA_PARTNER';
}

/**
 * Check if role can trigger AI analysis
 * Only CA roles can use AI features (not BUSINESS_CLIENT)
 */
export function canAnalyzeNotice(role: FirmRole): boolean {
  return role === 'CA_OWNER' || role === 'CA_PARTNER' || role === 'CA_STAFF';
}

/**
 * Check if role can update notice status
 */
export function canUpdateNoticeStatus(role: FirmRole): boolean {
  return role === 'CA_OWNER' || role === 'CA_PARTNER' || role === 'CA_STAFF';
}

/**
 * Check if role can delete notices
 * Only CA_OWNER can delete notices
 */
export function canDeleteNotice(role: FirmRole): boolean {
  return role === 'CA_OWNER';
}

/**
 * Check if role is a staff member (limited access)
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
 * Enforce upload notice permission
 */
export function enforceCanUploadNotice(role: FirmRole): void {
  if (!canUploadNotice(role)) {
    throw new UnauthorizedNoticeAccessError();
  }
}

/**
 * Enforce AI analysis permission
 */
export function enforceCanAnalyzeNotice(role: FirmRole): void {
  if (!canAnalyzeNotice(role)) {
    throw new UnauthorizedNoticeAccessError();
  }
}

/**
 * Enforce update permission
 */
export function enforceCanUpdateNoticeStatus(role: FirmRole): void {
  if (!canUpdateNoticeStatus(role)) {
    throw new UnauthorizedNoticeAccessError();
  }
}

/**
 * Enforce delete permission
 */
export function enforceCanDeleteNotice(role: FirmRole): void {
  if (!canDeleteNotice(role)) {
    throw new UnauthorizedNoticeAccessError();
  }
}

// ===========================================
// Client Access Rules
// ===========================================

/**
 * Determine which clients a user can access notices for
 * Returns filter criteria or null for all access
 */
export interface NoticeAccessFilter {
  type: 'ALL' | 'ASSIGNED_ONLY' | 'OWN_ONLY';
  assignedClientIds?: string[];
  ownClientId?: string;
}

/**
 * Get notice access filter based on role
 */
export function getNoticeAccessFilter(
  role: FirmRole,
  assignedClientIds: string[] = [],
  ownClientId?: string
): NoticeAccessFilter {
  switch (role) {
    case 'CA_OWNER':
    case 'CA_PARTNER':
      // Full access to all firm notices
      return { type: 'ALL' };
    
    case 'CA_STAFF':
      // Only assigned clients
      return { 
        type: 'ASSIGNED_ONLY', 
        assignedClientIds 
      };
    
    case 'BUSINESS_CLIENT':
      // Only own notices
      return { 
        type: 'OWN_ONLY', 
        ownClientId 
      };
    
    default:
      throw new UnauthorizedNoticeAccessError();
  }
}

/**
 * Check if user can access a specific notice
 */
export function canAccessNotice(
  role: FirmRole,
  noticeClientId: string,
  assignedClientIds: string[] = [],
  ownClientId?: string
): boolean {
  const filter = getNoticeAccessFilter(role, assignedClientIds, ownClientId);
  
  switch (filter.type) {
    case 'ALL':
      return true;
    case 'ASSIGNED_ONLY':
      return filter.assignedClientIds?.includes(noticeClientId) ?? false;
    case 'OWN_ONLY':
      return filter.ownClientId === noticeClientId;
    default:
      return false;
  }
}

/**
 * Enforce access to a specific notice
 */
export function enforceCanAccessNotice(
  role: FirmRole,
  noticeClientId: string,
  assignedClientIds: string[] = [],
  ownClientId?: string
): void {
  if (!canAccessNotice(role, noticeClientId, assignedClientIds, ownClientId)) {
    throw new UnauthorizedNoticeAccessError();
  }
}
