// ===========================================
// Dashboard Module - Priority Rules Unit Tests
// ===========================================

import { describe, it, expect } from 'vitest';
import {
  RISK_SCORES,
  URGENCY_THRESHOLDS,
  calculateDueDateScore,
  getUrgencyFromScore,
  getActionType,
  generateActionLink,
  canAccessDashboard,
  canViewStaffLoad,
  canViewAllFirmData,
} from '@/domain/dashboard/priority.rules';

describe('Priority Rules', () => {
  describe('RISK_SCORES', () => {
    it('should have valid score values', () => {
      expect(RISK_SCORES.TASK_OVERDUE).toBe(50);
      expect(RISK_SCORES.NOTICE_DUE_TODAY).toBe(50);
      expect(RISK_SCORES.GST_UNFILED_DUE_TODAY).toBe(45);
    });
    
    it('should have priority modifiers', () => {
      expect(RISK_SCORES.PRIORITY_URGENT).toBe(10);
      expect(RISK_SCORES.PRIORITY_HIGH).toBe(5);
    });
  });
  
  describe('URGENCY_THRESHOLDS', () => {
    it('should have correct threshold ranges', () => {
      expect(URGENCY_THRESHOLDS.CRITICAL.min).toBe(80);
      expect(URGENCY_THRESHOLDS.CRITICAL.max).toBe(100);
      expect(URGENCY_THRESHOLDS.HIGH.min).toBe(50);
      expect(URGENCY_THRESHOLDS.LOW.max).toBe(24);
    });
  });
  
  describe('calculateDueDateScore', () => {
    it('should return high score for overdue tasks', () => {
      const score = calculateDueDateScore(-1, true);
      expect(score).toBe(RISK_SCORES.TASK_OVERDUE);
    });
    
    it('should return due today score', () => {
      const score = calculateDueDateScore(0, true);
      expect(score).toBe(RISK_SCORES.TASK_DUE_TODAY);
    });
    
    it('should return due tomorrow score', () => {
      const score = calculateDueDateScore(1, true);
      expect(score).toBe(RISK_SCORES.TASK_DUE_TOMORROW);
    });
    
    it('should return due in 3 days score', () => {
      const score = calculateDueDateScore(3, true);
      expect(score).toBe(RISK_SCORES.TASK_DUE_IN_3_DAYS);
    });
    
    it('should return due in 7 days score', () => {
      const score = calculateDueDateScore(7, true);
      expect(score).toBe(RISK_SCORES.TASK_DUE_IN_7_DAYS);
    });
    
    it('should return 0 for tasks due more than 7 days', () => {
      const score = calculateDueDateScore(10, true);
      expect(score).toBe(0);
    });
    
    it('should handle notices differently', () => {
      const taskScore = calculateDueDateScore(2, true);
      const noticeScore = calculateDueDateScore(2, false);
      // Both should have reasonable scores for 2 days out
      expect(taskScore).toBeGreaterThan(0);
      expect(noticeScore).toBeGreaterThan(0);
    });
  });
  
  describe('getUrgencyFromScore', () => {
    it('should return CRITICAL for scores >= 80', () => {
      expect(getUrgencyFromScore(80)).toBe('CRITICAL');
      expect(getUrgencyFromScore(100)).toBe('CRITICAL');
      expect(getUrgencyFromScore(95)).toBe('CRITICAL');
    });
    
    it('should return HIGH for scores 50-79', () => {
      expect(getUrgencyFromScore(50)).toBe('HIGH');
      expect(getUrgencyFromScore(79)).toBe('HIGH');
      expect(getUrgencyFromScore(65)).toBe('HIGH');
    });
    
    it('should return MEDIUM for scores 25-49', () => {
      expect(getUrgencyFromScore(25)).toBe('MEDIUM');
      expect(getUrgencyFromScore(49)).toBe('MEDIUM');
      expect(getUrgencyFromScore(35)).toBe('MEDIUM');
    });
    
    it('should return LOW for scores 0-24', () => {
      expect(getUrgencyFromScore(0)).toBe('LOW');
      expect(getUrgencyFromScore(24)).toBe('LOW');
      expect(getUrgencyFromScore(10)).toBe('LOW');
    });
  });
  
  describe('getActionType', () => {
    it('should return COMPLETE_TASK for tasks', () => {
      const action = getActionType('TASK', 'COMPLIANCE_OVERDUE');
      expect(action).toBe('COMPLETE_TASK');
    });
    
    it('should return RESPOND_NOTICE for notices', () => {
      const action = getActionType('NOTICE', 'NOTICE_DEADLINE');
      expect(action).toBe('RESPOND_NOTICE');
    });
    
    it('should return FILE_RETURN for returns', () => {
      const action = getActionType('RETURN', 'GST_FILING_DUE');
      expect(action).toBe('FILE_RETURN');
    });
    
    it('should return REVIEW_RECONCILIATION for reconciliation', () => {
      const action = getActionType('RECONCILIATION', 'RECONCILIATION_GAP');
      expect(action).toBe('REVIEW_RECONCILIATION');
    });
  });
  
  describe('generateActionLink', () => {
    it('should generate task link', () => {
      const link = generateActionLink('TASK', 'task-123', 'client-456');
      expect(link).toContain('/dashboard/compliance');
      expect(link).toContain('taskId=task-123');
      expect(link).toContain('clientId=client-456');
    });
    
    it('should generate notice link', () => {
      const link = generateActionLink('NOTICE', 'notice-123', 'client-456');
      expect(link).toBe('/dashboard/notices/notice-123');
    });
    
    it('should generate return link', () => {
      const link = generateActionLink('RETURN', 'return-123', 'client-456');
      expect(link).toContain('/dashboard/gst-returns');
      expect(link).toContain('returnId=return-123');
    });
    
    it('should generate reconciliation link', () => {
      const link = generateActionLink('RECONCILIATION', 'recon-123', 'client-456');
      expect(link).toContain('/dashboard/gst-reconciliation');
      expect(link).toContain('runId=recon-123');
    });
  });
  
  describe('canAccessDashboard', () => {
    it('should allow CA_OWNER', () => {
      expect(canAccessDashboard('CA_OWNER')).toBe(true);
    });
    
    it('should allow CA_PARTNER', () => {
      expect(canAccessDashboard('CA_PARTNER')).toBe(true);
    });
    
    it('should allow CA_STAFF', () => {
      expect(canAccessDashboard('CA_STAFF')).toBe(true);
    });
    
    it('should deny BUSINESS_CLIENT', () => {
      expect(canAccessDashboard('BUSINESS_CLIENT')).toBe(false);
    });
  });
  
  describe('canViewStaffLoad', () => {
    it('should allow CA_OWNER only', () => {
      expect(canViewStaffLoad('CA_OWNER')).toBe(true);
      expect(canViewStaffLoad('CA_PARTNER')).toBe(false);
      expect(canViewStaffLoad('CA_STAFF')).toBe(false);
      expect(canViewStaffLoad('BUSINESS_CLIENT')).toBe(false);
    });
  });
  
  describe('canViewAllFirmData', () => {
    it('should allow CA_OWNER and CA_PARTNER', () => {
      expect(canViewAllFirmData('CA_OWNER')).toBe(true);
      expect(canViewAllFirmData('CA_PARTNER')).toBe(true);
    });
    
    it('should deny CA_STAFF and BUSINESS_CLIENT', () => {
      expect(canViewAllFirmData('CA_STAFF')).toBe(false);
      expect(canViewAllFirmData('BUSINESS_CLIENT')).toBe(false);
    });
  });
});
