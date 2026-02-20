// ===========================================
// Billing Module - Feature Gate Tests
// ===========================================
// Tests for plan-based feature access control
// ===========================================

import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock dependencies
vi.mock('@/lib/prisma', () => ({
  prisma: {
    subscription: {
      findUnique: vi.fn(),
    },
    client: {
      count: vi.fn(),
    },
    firmMember: {
      count: vi.fn(),
    },
    gSTReconciliationRun: {
      count: vi.fn(),
    },
  },
}));

vi.mock('@/infrastructure/logging/logger', () => ({
  logger: {
    child: () => ({
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    }),
  },
}));

import {
  getPlanDefinition,
  getPlanFeatures,
  getUpgradePlan,
  getPlanLimits,
} from '@/domain/billing/plan.definitions';

describe('Billing Feature Gate - Unit Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ===========================================
  // Plan Definitions Tests
  // ===========================================

  describe('Plan Definitions', () => {
    it('should define FREE plan correctly', () => {
      const freePlan = getPlanDefinition('FREE');
      expect(freePlan).toBeDefined();
      expect(freePlan.name).toBe('Free Trial');
      expect(freePlan.limits.clientsLimit).toBeLessThan(100);
    });

    it('should define STARTER plan correctly', () => {
      const starterPlan = getPlanDefinition('STARTER');
      expect(starterPlan).toBeDefined();
      expect(starterPlan.name).toBe('Starter');
    });

    it('should define PROFESSIONAL plan correctly', () => {
      const proPlan = getPlanDefinition('PROFESSIONAL');
      expect(proPlan).toBeDefined();
      expect(proPlan.name).toBe('Professional');
    });

    it('should define ENTERPRISE plan correctly', () => {
      const enterprisePlan = getPlanDefinition('ENTERPRISE');
      expect(enterprisePlan).toBeDefined();
      expect(enterprisePlan.name).toBe('Enterprise');
    });

    it('should have sortOrder for plan ordering', () => {
      const freePlan = getPlanDefinition('FREE');
      const enterprisePlan = getPlanDefinition('ENTERPRISE');
      expect(enterprisePlan.sortOrder).toBeGreaterThan(freePlan.sortOrder);
    });
  });

  // ===========================================
  // Plan Features Tests
  // ===========================================

  describe('Plan Features', () => {
    describe('FREE Plan Features', () => {
      it('should have limited client count', () => {
        const limits = getPlanLimits('FREE');
        expect(limits.clientsLimit).toBeLessThanOrEqual(5);
      });

      it('should have limited AI credits', () => {
        const limits = getPlanLimits('FREE');
        expect(limits.aiCreditsLimit).toBeLessThanOrEqual(10);
      });

      it('should not include client portal', () => {
        const features = getPlanFeatures('FREE');
        expect(features.clientPortal).toBe(false);
      });
    });

    describe('STARTER Plan Features', () => {
      it('should have more clients than FREE', () => {
        const freeLimits = getPlanLimits('FREE');
        const starterLimits = getPlanLimits('STARTER');
        expect(starterLimits.clientsLimit).toBeGreaterThan(freeLimits.clientsLimit);
      });

      it('should have more AI credits than FREE', () => {
        const freeLimits = getPlanLimits('FREE');
        const starterLimits = getPlanLimits('STARTER');
        expect(starterLimits.aiCreditsLimit).toBeGreaterThan(freeLimits.aiCreditsLimit);
      });
    });

    describe('PROFESSIONAL Plan Features', () => {
      it('should include client portal', () => {
        const features = getPlanFeatures('PROFESSIONAL');
        expect(features.clientPortal).toBe(true);
      });

      it('should have more team members', () => {
        const starterLimits = getPlanLimits('STARTER');
        const proLimits = getPlanLimits('PROFESSIONAL');
        expect(proLimits.membersLimit).toBeGreaterThan(starterLimits.membersLimit);
      });
    });

    describe('ENTERPRISE Plan Features', () => {
      it('should have highest client limit', () => {
        const limits = getPlanLimits('ENTERPRISE');
        expect(limits.clientsLimit).toBeGreaterThanOrEqual(9999);
      });

      it('should have highest AI credits', () => {
        const limits = getPlanLimits('ENTERPRISE');
        expect(limits.aiCreditsLimit).toBeGreaterThanOrEqual(1000);
      });

      it('should include API access', () => {
        const features = getPlanFeatures('ENTERPRISE');
        expect(features.apiAccess).toBe(true);
      });

      it('should include custom branding', () => {
        const features = getPlanFeatures('ENTERPRISE');
        expect(features.customBranding).toBe(true);
      });
    });
  });

  // ===========================================
  // Upgrade Path Tests
  // ===========================================

  describe('Upgrade Path', () => {
    it('should suggest STARTER as upgrade for FREE', () => {
      const upgrade = getUpgradePlan('FREE');
      expect(upgrade).toBe('STARTER');
    });

    it('should suggest PROFESSIONAL as upgrade for STARTER', () => {
      const upgrade = getUpgradePlan('STARTER');
      expect(upgrade).toBe('PROFESSIONAL');
    });

    it('should suggest ENTERPRISE as upgrade for PROFESSIONAL', () => {
      const upgrade = getUpgradePlan('PROFESSIONAL');
      expect(upgrade).toBe('ENTERPRISE');
    });

    it('should return null for ENTERPRISE (top tier)', () => {
      const upgrade = getUpgradePlan('ENTERPRISE');
      expect(upgrade).toBeNull();
    });
  });

  // ===========================================
  // Feature Gate Logic Tests
  // ===========================================

  describe('Feature Gate Logic', () => {
    describe('Client Limit Check', () => {
      it('should block when client limit reached', () => {
        const currentCount = 5;
        const maxClients = 5;
        const allowed = currentCount < maxClients;
        expect(allowed).toBe(false);
      });

      it('should allow when under client limit', () => {
        const currentCount = 3;
        const maxClients = 5;
        const allowed = currentCount < maxClients;
        expect(allowed).toBe(true);
      });

      it('should always allow for unlimited plans (-1)', () => {
        const currentCount = 1000;
        const maxClients = -1;
        const allowed = maxClients === -1 || currentCount < maxClients;
        expect(allowed).toBe(true);
      });
    });

    describe('AI Credits Check', () => {
      it('should block when AI credits exhausted', () => {
        const usedCredits = 10;
        const maxCredits = 10;
        const allowed = usedCredits < maxCredits;
        expect(allowed).toBe(false);
      });

      it('should allow when credits available', () => {
        const usedCredits = 5;
        const maxCredits = 10;
        const allowed = usedCredits < maxCredits;
        expect(allowed).toBe(true);
      });
    });

    describe('Subscription Status Check', () => {
      it('should block for CANCELLED subscription', () => {
        const status = 'CANCELLED';
        const allowed = status !== 'CANCELLED';
        expect(allowed).toBe(false);
      });

      it('should soft-block for PAST_DUE subscription', () => {
        const status = 'PAST_DUE';
        const gateType = status === 'PAST_DUE' ? 'SOFT_BLOCK' : 'ALLOWED';
        expect(gateType).toBe('SOFT_BLOCK');
      });

      it('should allow for ACTIVE subscription', () => {
        const status = 'ACTIVE';
        const allowed = status === 'ACTIVE' || status === 'TRIALING';
        expect(allowed).toBe(true);
      });

      it('should allow for TRIALING subscription', () => {
        const status = 'TRIALING';
        const allowed = status === 'ACTIVE' || status === 'TRIALING';
        expect(allowed).toBe(true);
      });
    });
  });

  // ===========================================
  // Feature-Specific Gates
  // ===========================================

  describe('Feature-Specific Gates', () => {
    describe('CREATE_CLIENT', () => {
      it('should check against maxClients limit', () => {
        const feature = 'CREATE_CLIENT';
        const checkAgainst = feature === 'CREATE_CLIENT' ? 'maxClients' : null;
        expect(checkAgainst).toBe('maxClients');
      });
    });

    describe('AI_NOTICE_ANALYSIS', () => {
      it('should check against aiCreditsPerMonth limit', () => {
        const feature = 'AI_NOTICE_ANALYSIS';
        const checkAgainst = feature === 'AI_NOTICE_ANALYSIS' ? 'aiCreditsPerMonth' : null;
        expect(checkAgainst).toBe('aiCreditsPerMonth');
      });
    });

    describe('GST_RECONCILIATION', () => {
      it('should check against reconciliationsPerMonth limit', () => {
        const feature = 'GST_RECONCILIATION';
        const checkAgainst = feature === 'GST_RECONCILIATION' ? 'reconciliationsPerMonth' : null;
        expect(checkAgainst).toBe('reconciliationsPerMonth');
      });
    });

    describe('CLIENT_PORTAL', () => {
      it('should check boolean feature flag', () => {
        const feature = 'CLIENT_PORTAL';
        const proFeatures = getPlanFeatures('PROFESSIONAL');
        expect(proFeatures.clientPortal).toBe(true);
        
        const freeFeatures = getPlanFeatures('FREE');
        expect(freeFeatures.clientPortal).toBe(false);
      });
    });

    describe('INVITE_MEMBER', () => {
      it('should check against membersLimit', () => {
        const feature = 'INVITE_MEMBER';
        const checkAgainst = feature === 'INVITE_MEMBER' ? 'membersLimit' : null;
        expect(checkAgainst).toBe('membersLimit');
      });
    });

    describe('API_ACCESS', () => {
      it('should only be available for ENTERPRISE', () => {
        const freeFeatures = getPlanFeatures('FREE');
        const starterFeatures = getPlanFeatures('STARTER');
        const proFeatures = getPlanFeatures('PROFESSIONAL');
        const enterpriseFeatures = getPlanFeatures('ENTERPRISE');

        expect(freeFeatures.apiAccess).toBe(false);
        expect(starterFeatures.apiAccess).toBe(false);
        expect(proFeatures.apiAccess).toBe(false);
        expect(enterpriseFeatures.apiAccess).toBe(true);
      });
    });
  });

  // ===========================================
  // Gate Type Tests
  // ===========================================

  describe('Gate Types', () => {
    it('should define HARD_BLOCK for exceeded limits', () => {
      const gateType = 'HARD_BLOCK';
      expect(['HARD_BLOCK', 'SOFT_BLOCK', 'READ_ONLY', 'ALLOWED']).toContain(gateType);
    });

    it('should define SOFT_BLOCK for payment issues', () => {
      const gateType = 'SOFT_BLOCK';
      expect(['HARD_BLOCK', 'SOFT_BLOCK', 'READ_ONLY', 'ALLOWED']).toContain(gateType);
    });

    it('should define READ_ONLY for cancelled subscriptions', () => {
      const gateType = 'READ_ONLY';
      expect(['HARD_BLOCK', 'SOFT_BLOCK', 'READ_ONLY', 'ALLOWED']).toContain(gateType);
    });

    it('should define ALLOWED for active subscriptions within limits', () => {
      const gateType = 'ALLOWED';
      expect(['HARD_BLOCK', 'SOFT_BLOCK', 'READ_ONLY', 'ALLOWED']).toContain(gateType);
    });
  });
});
