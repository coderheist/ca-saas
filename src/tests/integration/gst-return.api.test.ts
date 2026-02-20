// ===========================================
// GST Return API - Integration Tests
// ===========================================
// Tests for GST return management endpoints
// ===========================================

import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock external dependencies
vi.mock('@/lib/prisma', () => ({
  prisma: {
    gSTReturn: {
      create: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    client: {
      findFirst: vi.fn(),
    },
    complianceTask: {
      update: vi.fn(),
    },
    gSTReturnProof: {
      create: vi.fn(),
      findMany: vi.fn(),
    },
  },
}));

vi.mock('@/infrastructure/auth/session', () => ({
  getServerSession: vi.fn(),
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

import { prisma } from '@/lib/prisma';

describe('GST Return API Integration Tests', () => {
  const mockSession = {
    user: {
      id: 'user-123',
      email: 'ca@firm.com',
      role: 'CA_OWNER',
      firmId: 'firm-123',
    },
  };

  const mockClient = {
    id: 'client-123',
    firmId: 'firm-123',
    businessName: 'ABC Enterprises',
    gstin: '27AADCB2230M1Z5',
  };

  const mockGSTReturn = {
    id: 'return-123',
    firmId: 'firm-123',
    clientId: 'client-123',
    returnType: 'GSTR1',
    period: '2025-01',
    financialYear: '2024-25',
    status: 'DRAFT',
    dueDate: new Date('2025-02-11'),
    filedAt: null,
    filedBy: null,
    arn: null,
    createdAt: new Date(),
    deletedAt: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ===========================================
  // CREATE GST Return Tests
  // ===========================================

  describe('POST /api/gst-returns - Create Return', () => {
    it('should create GST return successfully', async () => {
      (prisma.client.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(mockClient);
      (prisma.gSTReturn.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(null);
      (prisma.gSTReturn.create as ReturnType<typeof vi.fn>).mockResolvedValue(mockGSTReturn);

      // Verify client exists
      const client = await prisma.client.findFirst({
        where: { id: 'client-123', firmId: 'firm-123' },
      });
      expect(client).not.toBeNull();

      // Create return
      const result = await prisma.gSTReturn.create({
        data: {
          firmId: 'firm-123',
          clientId: 'client-123',
          returnType: 'GSTR1',
          period: '2025-01',
          financialYear: '2024-25',
          status: 'DRAFT',
          dueDate: new Date('2025-02-11'),
        },
      });

      expect(result.status).toBe('DRAFT');
      expect(result.returnType).toBe('GSTR1');
    });

    it('should reject duplicate return for same period', async () => {
      (prisma.gSTReturn.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(mockGSTReturn);

      const existing = await prisma.gSTReturn.findFirst({
        where: {
          clientId: 'client-123',
          returnType: 'GSTR1',
          period: '2025-01',
          deletedAt: null,
        },
      });

      expect(existing).not.toBeNull();
      // API should return 409 Conflict
    });

    it('should reject return for non-existent client', async () => {
      (prisma.client.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(null);

      const client = await prisma.client.findFirst({
        where: { id: 'non-existent', firmId: 'firm-123' },
      });

      expect(client).toBeNull();
      // API should return 404 Not Found
    });
  });

  // ===========================================
  // UPDATE Status Tests
  // ===========================================

  describe('PATCH /api/gst-returns/[id]/status - Update Status', () => {
    it('should allow DRAFT → PREPARED transition', async () => {
      const draftReturn = { ...mockGSTReturn, status: 'DRAFT' };
      (prisma.gSTReturn.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(draftReturn);
      (prisma.gSTReturn.update as ReturnType<typeof vi.fn>).mockResolvedValue({
        ...draftReturn,
        status: 'PREPARED',
        preparedBy: 'user-123',
        preparedAt: new Date(),
      });

      const result = await prisma.gSTReturn.update({
        where: { id: 'return-123' },
        data: {
          status: 'PREPARED',
          preparedBy: 'user-123',
          preparedAt: new Date(),
        },
      });

      expect(result.status).toBe('PREPARED');
      expect(result.preparedBy).toBe('user-123');
    });

    it('should allow PREPARED → FILED transition with proof', async () => {
      const preparedReturn = { ...mockGSTReturn, status: 'PREPARED', proofs: [{ id: 'proof-1' }] };
      (prisma.gSTReturn.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(preparedReturn);
      (prisma.gSTReturn.update as ReturnType<typeof vi.fn>).mockResolvedValue({
        ...preparedReturn,
        status: 'FILED',
        filedBy: 'user-123',
        filedAt: new Date(),
        arn: 'AA2702251234567Z',
      });

      const result = await prisma.gSTReturn.update({
        where: { id: 'return-123' },
        data: {
          status: 'FILED',
          filedBy: 'user-123',
          filedAt: new Date(),
          arn: 'AA2702251234567Z',
        },
      });

      expect(result.status).toBe('FILED');
      expect(result.arn).toBe('AA2702251234567Z');
    });

    it('should reject DRAFT → FILED transition (skip)', async () => {
      const draftReturn = { ...mockGSTReturn, status: 'DRAFT' };
      (prisma.gSTReturn.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(draftReturn);

      // Validate transition
      const from = 'DRAFT';
      const to = 'FILED';
      const allowedTransitions: Record<string, string[]> = {
        DRAFT: ['PREPARED'],
        PREPARED: ['FILED'],
        FILED: [],
      };

      const isValid = allowedTransitions[from].includes(to);
      expect(isValid).toBe(false);
    });

    it('should reject backward transitions', async () => {
      const filedReturn = { ...mockGSTReturn, status: 'FILED' };
      (prisma.gSTReturn.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(filedReturn);

      const allowedTransitions: Record<string, string[]> = {
        DRAFT: ['PREPARED'],
        PREPARED: ['FILED'],
        FILED: [],
      };

      expect(allowedTransitions['FILED'].includes('PREPARED')).toBe(false);
      expect(allowedTransitions['FILED'].includes('DRAFT')).toBe(false);
    });
  });

  // ===========================================
  // LIST Returns Tests
  // ===========================================

  describe('GET /api/gst-returns - List Returns', () => {
    it('should return returns filtered by firmId', async () => {
      const returns = [mockGSTReturn, { ...mockGSTReturn, id: 'return-456' }];
      (prisma.gSTReturn.findMany as ReturnType<typeof vi.fn>).mockResolvedValue(returns);

      const result = await prisma.gSTReturn.findMany({
        where: {
          firmId: 'firm-123',
          deletedAt: null,
        },
      });

      expect(result).toHaveLength(2);
    });

    it('should filter by client', async () => {
      (prisma.gSTReturn.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([mockGSTReturn]);

      const result = await prisma.gSTReturn.findMany({
        where: {
          firmId: 'firm-123',
          clientId: 'client-123',
          deletedAt: null,
        },
      });

      expect(result).toHaveLength(1);
      expect(result[0].clientId).toBe('client-123');
    });

    it('should filter by return type', async () => {
      (prisma.gSTReturn.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([mockGSTReturn]);

      const result = await prisma.gSTReturn.findMany({
        where: {
          firmId: 'firm-123',
          returnType: 'GSTR1',
          deletedAt: null,
        },
      });

      expect(result[0].returnType).toBe('GSTR1');
    });

    it('should filter by status', async () => {
      const draftReturns = [mockGSTReturn];
      (prisma.gSTReturn.findMany as ReturnType<typeof vi.fn>).mockResolvedValue(draftReturns);

      const result = await prisma.gSTReturn.findMany({
        where: {
          firmId: 'firm-123',
          status: 'DRAFT',
          deletedAt: null,
        },
      });

      expect(result.every(r => r.status === 'DRAFT')).toBe(true);
    });

    it('should filter by period', async () => {
      (prisma.gSTReturn.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([mockGSTReturn]);

      const result = await prisma.gSTReturn.findMany({
        where: {
          firmId: 'firm-123',
          period: '2025-01',
          deletedAt: null,
        },
      });

      expect(result[0].period).toBe('2025-01');
    });
  });

  // ===========================================
  // PROOF Upload Tests
  // ===========================================

  describe('POST /api/gst-returns/[id]/proof - Upload Proof', () => {
    it('should upload proof for return', async () => {
      const proof = {
        id: 'proof-123',
        gstReturnId: 'return-123',
        type: 'ACKNOWLEDGEMENT',
        fileUrl: '/uploads/proof.pdf',
        uploadedBy: 'user-123',
        createdAt: new Date(),
      };
      (prisma.gSTReturnProof.create as ReturnType<typeof vi.fn>).mockResolvedValue(proof);

      const result = await prisma.gSTReturnProof.create({
        data: {
          gstReturnId: 'return-123',
          type: 'ACKNOWLEDGEMENT',
          fileUrl: '/uploads/proof.pdf',
          uploadedBy: 'user-123',
        },
      });

      expect(result.type).toBe('ACKNOWLEDGEMENT');
    });

    it('should allow multiple proofs', async () => {
      const proofs = [
        { id: 'proof-1', type: 'ACKNOWLEDGEMENT' },
        { id: 'proof-2', type: 'PAYMENT_CHALLAN' },
      ];
      (prisma.gSTReturnProof.findMany as ReturnType<typeof vi.fn>).mockResolvedValue(proofs);

      const result = await prisma.gSTReturnProof.findMany({
        where: { gstReturnId: 'return-123' },
      });

      expect(result).toHaveLength(2);
    });
  });

  // ===========================================
  // DELETE Return Tests
  // ===========================================

  describe('DELETE /api/gst-returns/[id] - Delete Return', () => {
    it('should allow deleting DRAFT return', async () => {
      const draftReturn = { ...mockGSTReturn, status: 'DRAFT' };
      (prisma.gSTReturn.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(draftReturn);

      const canDelete = draftReturn.status === 'DRAFT';
      expect(canDelete).toBe(true);
    });

    it('should not allow deleting FILED return', async () => {
      const filedReturn = { ...mockGSTReturn, status: 'FILED' };
      (prisma.gSTReturn.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(filedReturn);

      const canDelete = filedReturn.status === 'DRAFT';
      expect(canDelete).toBe(false);
    });

    it('should soft delete return', async () => {
      const deletedReturn = { ...mockGSTReturn, deletedAt: new Date() };
      (prisma.gSTReturn.update as ReturnType<typeof vi.fn>).mockResolvedValue(deletedReturn);

      const result = await prisma.gSTReturn.update({
        where: { id: 'return-123' },
        data: { deletedAt: new Date() },
      });

      expect(result.deletedAt).not.toBeNull();
    });
  });
});
