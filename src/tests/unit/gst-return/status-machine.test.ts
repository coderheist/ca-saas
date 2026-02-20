// ===========================================
// GST Return Module - Status Machine Tests
// ===========================================
// Tests for GST return status transitions
// ===========================================

import { describe, it, expect } from 'vitest';
import {
  isValidTransition,
  validateTransition,
  getAllowedNextStatuses,
  canEditReturnData,
  canDeleteReturnByStatus,
  isTerminalState,
  requiresProofForTransition,
} from '@/domain/gst-return/status-machine';
import { InvalidStatusTransitionError } from '@/domain/gst-return/gst-return.types';

describe('GST Return Status Machine - Unit Tests', () => {
  // ===========================================
  // Valid Transitions Tests
  // ===========================================

  describe('Valid Transitions', () => {
    it('should allow DRAFT → PREPARED', () => {
      expect(isValidTransition('DRAFT', 'PREPARED')).toBe(true);
    });

    it('should allow PREPARED → FILED', () => {
      expect(isValidTransition('PREPARED', 'FILED')).toBe(true);
    });

    it('should not allow backward transitions', () => {
      expect(isValidTransition('PREPARED', 'DRAFT')).toBe(false);
      expect(isValidTransition('FILED', 'PREPARED')).toBe(false);
      expect(isValidTransition('FILED', 'DRAFT')).toBe(false);
    });

    it('should not allow skip transitions', () => {
      expect(isValidTransition('DRAFT', 'FILED')).toBe(false);
    });

    it('should not allow same state transitions', () => {
      expect(isValidTransition('DRAFT', 'DRAFT')).toBe(false);
      expect(isValidTransition('PREPARED', 'PREPARED')).toBe(false);
      expect(isValidTransition('FILED', 'FILED')).toBe(false);
    });
  });

  // ===========================================
  // Validate Transition Tests
  // ===========================================

  describe('Validate Transition', () => {
    it('should not throw for valid transitions', () => {
      expect(() => validateTransition('DRAFT', 'PREPARED')).not.toThrow();
      expect(() => validateTransition('PREPARED', 'FILED')).not.toThrow();
    });

    it('should throw InvalidStatusTransitionError for invalid transitions', () => {
      expect(() => validateTransition('DRAFT', 'FILED')).toThrow(InvalidStatusTransitionError);
      expect(() => validateTransition('PREPARED', 'DRAFT')).toThrow(InvalidStatusTransitionError);
      expect(() => validateTransition('FILED', 'DRAFT')).toThrow(InvalidStatusTransitionError);
    });
  });

  // ===========================================
  // Get Allowed Next Statuses Tests
  // ===========================================

  describe('Get Allowed Next Statuses', () => {
    it('should return PREPARED for DRAFT status', () => {
      const allowed = getAllowedNextStatuses('DRAFT');
      expect(allowed).toContain('PREPARED');
      expect(allowed).toHaveLength(1);
    });

    it('should return FILED for PREPARED status', () => {
      const allowed = getAllowedNextStatuses('PREPARED');
      expect(allowed).toContain('FILED');
      expect(allowed).toHaveLength(1);
    });

    it('should return empty array for FILED status', () => {
      const allowed = getAllowedNextStatuses('FILED');
      expect(allowed).toHaveLength(0);
    });
  });

  // ===========================================
  // Edit Permission Tests
  // ===========================================

  describe('Edit Permissions', () => {
    it('should allow editing DRAFT returns', () => {
      expect(canEditReturnData('DRAFT')).toBe(true);
    });

    it('should not allow editing PREPARED returns', () => {
      expect(canEditReturnData('PREPARED')).toBe(false);
    });

    it('should not allow editing FILED returns', () => {
      expect(canEditReturnData('FILED')).toBe(false);
    });
  });

  // ===========================================
  // Delete Permission Tests
  // ===========================================

  describe('Delete Permissions', () => {
    it('should allow deleting DRAFT returns', () => {
      expect(canDeleteReturnByStatus('DRAFT')).toBe(true);
    });

    it('should not allow deleting PREPARED returns', () => {
      expect(canDeleteReturnByStatus('PREPARED')).toBe(false);
    });

    it('should not allow deleting FILED returns', () => {
      expect(canDeleteReturnByStatus('FILED')).toBe(false);
    });
  });

  // ===========================================
  // Terminal State Tests
  // ===========================================

  describe('Terminal State', () => {
    it('should identify FILED as terminal state', () => {
      expect(isTerminalState('FILED')).toBe(true);
    });

    it('should not identify DRAFT as terminal state', () => {
      expect(isTerminalState('DRAFT')).toBe(false);
    });

    it('should not identify PREPARED as terminal state', () => {
      expect(isTerminalState('PREPARED')).toBe(false);
    });
  });

  // ===========================================
  // Proof Requirement Tests
  // ===========================================

  describe('Proof Requirements', () => {
    it('should require proof when moving to FILED', () => {
      expect(requiresProofForTransition('DRAFT', 'FILED')).toBe(true);
      expect(requiresProofForTransition('PREPARED', 'FILED')).toBe(true);
    });

    it('should not require proof for other transitions', () => {
      expect(requiresProofForTransition('DRAFT', 'PREPARED')).toBe(false);
    });
  });

  // ===========================================
  // Status Flow Consistency Tests
  // ===========================================

  describe('Status Flow Consistency', () => {
    it('should have exactly one path from DRAFT to FILED', () => {
      // DRAFT -> PREPARED -> FILED is the only valid path
      const path: string[] = ['DRAFT'];
      let current = 'DRAFT' as const;
      
      while (!isTerminalState(current)) {
        const next = getAllowedNextStatuses(current);
        expect(next.length).toBeLessThanOrEqual(1);
        if (next.length === 1) {
          current = next[0] as any;
          path.push(current);
        } else {
          break;
        }
      }
      
      expect(path).toEqual(['DRAFT', 'PREPARED', 'FILED']);
    });

    it('should ensure terminal state has no forward transitions', () => {
      const terminalStatuses = ['FILED'] as const;
      
      terminalStatuses.forEach(status => {
        const next = getAllowedNextStatuses(status);
        expect(next).toHaveLength(0);
      });
    });
  });

  // ===========================================
  // Idempotency Tests
  // ===========================================

  describe('Idempotency', () => {
    it('should be consistent when checking same transition multiple times', () => {
      for (let i = 0; i < 5; i++) {
        expect(isValidTransition('DRAFT', 'PREPARED')).toBe(true);
        expect(isValidTransition('DRAFT', 'FILED')).toBe(false);
      }
    });

    it('should be stateless', () => {
      // Running validation multiple times shouldn't change results
      validateTransition('DRAFT', 'PREPARED');
      validateTransition('PREPARED', 'FILED');
      
      expect(isValidTransition('DRAFT', 'PREPARED')).toBe(true);
      expect(isValidTransition('PREPARED', 'FILED')).toBe(true);
    });
  });
});
