// ===========================================
// Notice Module - Policy Unit Tests
// ===========================================

import { describe, it, expect } from 'vitest';
import {
  canUploadNotice,
  canAnalyzeNotice,
  canAccessNotice,
  canDeleteNotice,
  getNoticeAccessFilter,
} from '@/domain/notice/notice.policy';
import type { FirmRole } from '@/domain/identity/identity.types';

describe('Notice Policy', () => {
  // Test client IDs
  const clientId = 'client-123';
  const otherClientId = 'client-456';
  const assignedClientIds = [clientId];
  const ownClientId = clientId;

  describe('canUploadNotice', () => {
    it('should allow CA_OWNER to upload notices', () => {
      expect(canUploadNotice('CA_OWNER')).toBe(true);
    });

    it('should allow CA_PARTNER to upload notices', () => {
      expect(canUploadNotice('CA_PARTNER')).toBe(true);
    });

    it('should allow CA_STAFF to upload notices', () => {
      expect(canUploadNotice('CA_STAFF')).toBe(true);
    });

    it('should allow BUSINESS_CLIENT to upload notices', () => {
      expect(canUploadNotice('BUSINESS_CLIENT')).toBe(true);
    });
  });

  describe('canAnalyzeNotice', () => {
    it('should allow CA_OWNER to analyze notices', () => {
      expect(canAnalyzeNotice('CA_OWNER')).toBe(true);
    });

    it('should allow CA_PARTNER to analyze notices', () => {
      expect(canAnalyzeNotice('CA_PARTNER')).toBe(true);
    });

    it('should allow CA_STAFF to analyze notices', () => {
      expect(canAnalyzeNotice('CA_STAFF')).toBe(true);
    });

    it('should deny BUSINESS_CLIENT from analyzing notices', () => {
      // Clients can view but not trigger analysis themselves
      expect(canAnalyzeNotice('BUSINESS_CLIENT')).toBe(false);
    });
  });

  describe('canAccessNotice', () => {
    it('should allow CA_OWNER to access any firm notice', () => {
      expect(canAccessNotice('CA_OWNER', clientId)).toBe(true);
    });

    it('should allow CA_PARTNER to access any firm notice', () => {
      expect(canAccessNotice('CA_PARTNER', clientId)).toBe(true);
    });

    it('should allow CA_STAFF to access assigned notices', () => {
      expect(canAccessNotice('CA_STAFF', clientId, assignedClientIds)).toBe(true);
    });

    it('should deny CA_STAFF access to non-assigned notices', () => {
      expect(canAccessNotice('CA_STAFF', otherClientId, assignedClientIds)).toBe(false);
    });

    it('should allow BUSINESS_CLIENT to access own notices', () => {
      expect(canAccessNotice('BUSINESS_CLIENT', clientId, [], ownClientId)).toBe(true);
    });

    it('should deny BUSINESS_CLIENT access to others notices', () => {
      expect(canAccessNotice('BUSINESS_CLIENT', otherClientId, [], ownClientId)).toBe(false);
    });
  });

  describe('canDeleteNotice', () => {
    it('should allow CA_OWNER to delete notices', () => {
      expect(canDeleteNotice('CA_OWNER')).toBe(true);
    });

    it('should deny CA_PARTNER from deleting notices', () => {
      // Per implementation, only CA_OWNER can delete
      expect(canDeleteNotice('CA_PARTNER')).toBe(false);
    });

    it('should deny CA_STAFF from deleting notices', () => {
      expect(canDeleteNotice('CA_STAFF')).toBe(false);
    });

    it('should deny BUSINESS_CLIENT from deleting notices', () => {
      expect(canDeleteNotice('BUSINESS_CLIENT')).toBe(false);
    });
  });

  describe('getNoticeAccessFilter', () => {
    it('should return ALL filter for CA_OWNER', () => {
      const filter = getNoticeAccessFilter('CA_OWNER');
      expect(filter.type).toBe('ALL');
    });

    it('should return ALL filter for CA_PARTNER', () => {
      const filter = getNoticeAccessFilter('CA_PARTNER');
      expect(filter.type).toBe('ALL');
    });

    it('should return ASSIGNED_ONLY filter for CA_STAFF', () => {
      const filter = getNoticeAccessFilter('CA_STAFF', assignedClientIds);
      expect(filter.type).toBe('ASSIGNED_ONLY');
      expect(filter.assignedClientIds).toEqual(assignedClientIds);
    });

    it('should return OWN_ONLY filter for BUSINESS_CLIENT', () => {
      const filter = getNoticeAccessFilter('BUSINESS_CLIENT', [], ownClientId);
      expect(filter.type).toBe('OWN_ONLY');
      expect(filter.ownClientId).toBe(ownClientId);
    });
  });
});
