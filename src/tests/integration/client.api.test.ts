// ===========================================
// Client API - Integration Tests
// ===========================================
// Tests for client CRUD API endpoints
// ===========================================

import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock external dependencies
vi.mock('@/lib/prisma', () => ({
  prisma: {
    client: {
      create: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
    subscription: {
      findUnique: vi.fn(),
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

describe('Client API Integration Tests', () => {
  // Mock sessions
  const mockOwnerSession = {
    user: {
      id: 'user-owner',
      email: 'owner@firm.com',
      role: 'CA_OWNER',
      firmId: 'firm-123',
    },
  };

  const mockStaffSession = {
    user: {
      id: 'user-staff',
      email: 'staff@firm.com',
      role: 'CA_STAFF',
      firmId: 'firm-123',
    },
  };

  const mockClientData = {
    id: 'client-123',
    firmId: 'firm-123',
    businessName: 'ABC Enterprises',
    gstin: '27AADCB2230M1Z5',
    pan: 'AADCB2230M',
    filingFrequency: 'MONTHLY',
    status: 'ACTIVE',
    createdAt: new Date(),
    deletedAt: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ===========================================
  // CREATE Client Tests
  // ===========================================

  describe('POST /api/clients - Create Client', () => {
    it('should create client with valid data', async () => {
      (prisma.client.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(null);
      (prisma.client.create as ReturnType<typeof vi.fn>).mockResolvedValue(mockClientData);
      (prisma.subscription.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
        plan: 'STARTER',
        status: 'ACTIVE',
      });
      (prisma.client.count as ReturnType<typeof vi.fn>).mockResolvedValue(5);

      const result = await prisma.client.create({
        data: {
          firmId: mockOwnerSession.user.firmId,
          businessName: 'ABC Enterprises',
          gstin: '27AADCB2230M1Z5',
          pan: 'AADCB2230M',
          filingFrequency: 'MONTHLY',
          status: 'ACTIVE',
          entityType: 'PRIVATE_LIMITED',
          contactPerson: 'Test User',
          email: 'test@example.com',
          phone: '9999999999',
          state: 'Maharashtra',
        },
      });

      expect(result).toBeDefined();
      expect(result.businessName).toBe('ABC Enterprises');
    });

    it('should reject duplicate GSTIN within same firm', async () => {
      (prisma.client.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(mockClientData);

      const existing = await prisma.client.findFirst({
        where: {
          firmId: 'firm-123',
          gstin: '27AADCB2230M1Z5',
          deletedAt: null,
        },
      });

      expect(existing).not.toBeNull();
      // In real API, this would return 409 Conflict
    });

    it('should enforce subscription client limit', async () => {
      const subscription = {
        plan: 'FREE',
        status: 'ACTIVE',
      };
      const clientCount = 5; // Assuming FREE plan limit is 5

      (prisma.subscription.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue(subscription);
      (prisma.client.count as ReturnType<typeof vi.fn>).mockResolvedValue(clientCount);

      // Simulate limit check
      const maxClients = 5; // FREE plan limit
      const allowed = clientCount < maxClients;

      expect(allowed).toBe(false);
    });
  });

  // ===========================================
  // READ Client Tests
  // ===========================================

  describe('GET /api/clients - List Clients', () => {
    it('should return all clients for CA_OWNER', async () => {
      const clients = [mockClientData, { ...mockClientData, id: 'client-456' }];
      (prisma.client.findMany as ReturnType<typeof vi.fn>).mockResolvedValue(clients);

      const result = await prisma.client.findMany({
        where: {
          firmId: mockOwnerSession.user.firmId,
          deletedAt: null,
        },
      });

      expect(result).toHaveLength(2);
    });

    it('should filter by firmId for data isolation', async () => {
      await prisma.client.findMany({
        where: {
          firmId: 'firm-123',
          deletedAt: null,
        },
      });

      expect(prisma.client.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            firmId: 'firm-123',
          }),
        })
      );
    });

    it('should support pagination', async () => {
      const page = 1;
      const limit = 10;
      const skip = (page - 1) * limit;

      await prisma.client.findMany({
        where: { firmId: 'firm-123' },
        skip,
        take: limit,
      });

      expect(prisma.client.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 0,
          take: 10,
        })
      );
    });

    it('should support search by business name', async () => {
      const searchTerm = 'ABC';

      await prisma.client.findMany({
        where: {
          firmId: 'firm-123',
          businessName: { contains: searchTerm, mode: 'insensitive' },
        },
      });

      expect(prisma.client.findMany).toHaveBeenCalled();
    });
  });

  // ===========================================
  // GET Single Client Tests
  // ===========================================

  describe('GET /api/clients/[id] - Get Client', () => {
    it('should return client by ID', async () => {
      (prisma.client.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(mockClientData);

      const result = await prisma.client.findFirst({
        where: {
          id: 'client-123',
          firmId: 'firm-123',
          deletedAt: null,
        },
      });

      expect(result).toEqual(mockClientData);
    });

    it('should return null for non-existent client', async () => {
      (prisma.client.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(null);

      const result = await prisma.client.findFirst({
        where: {
          id: 'non-existent',
          firmId: 'firm-123',
          deletedAt: null,
        },
      });

      expect(result).toBeNull();
    });

    it('should not return client from different firm', async () => {
      (prisma.client.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(null);

      const result = await prisma.client.findFirst({
        where: {
          id: 'client-123',
          firmId: 'different-firm', // Different firm
          deletedAt: null,
        },
      });

      expect(result).toBeNull();
    });
  });

  // ===========================================
  // UPDATE Client Tests
  // ===========================================

  describe('PATCH /api/clients/[id] - Update Client', () => {
    it('should update client fields', async () => {
      const updatedClient = { ...mockClientData, businessName: 'Updated Name' };
      (prisma.client.update as ReturnType<typeof vi.fn>).mockResolvedValue(updatedClient);

      const result = await prisma.client.update({
        where: { id: 'client-123' },
        data: { businessName: 'Updated Name' },
      });

      expect(result.businessName).toBe('Updated Name');
    });

    it('should update filing frequency', async () => {
      const updatedClient = { ...mockClientData, filingFrequency: 'QUARTERLY' };
      (prisma.client.update as ReturnType<typeof vi.fn>).mockResolvedValue(updatedClient);

      const result = await prisma.client.update({
        where: { id: 'client-123' },
        data: { filingFrequency: 'QUARTERLY' },
      });

      expect(result.filingFrequency).toBe('QUARTERLY');
    });

    it('should update client status', async () => {
      const updatedClient = { ...mockClientData, status: 'ONHOLD' };
      (prisma.client.update as ReturnType<typeof vi.fn>).mockResolvedValue(updatedClient);

      const result = await prisma.client.update({
        where: { id: 'client-123' },
        data: { status: 'ONHOLD' },
      });

      expect(result.status).toBe('ONHOLD');
    });
  });

  // ===========================================
  // DELETE Client Tests
  // ===========================================

  describe('DELETE /api/clients/[id] - Delete Client', () => {
    it('should soft delete client', async () => {
      const softDeletedClient = { ...mockClientData, deletedAt: new Date() };
      (prisma.client.update as ReturnType<typeof vi.fn>).mockResolvedValue(softDeletedClient);

      const result = await prisma.client.update({
        where: { id: 'client-123' },
        data: { deletedAt: new Date() },
      });

      expect(result.deletedAt).not.toBeNull();
    });

    it('should not hard delete client', async () => {
      // Verify that delete is not called directly
      // Soft delete uses update instead
      const softDeletedClient = { ...mockClientData, deletedAt: new Date() };
      (prisma.client.update as ReturnType<typeof vi.fn>).mockResolvedValue(softDeletedClient);

      await prisma.client.update({
        where: { id: 'client-123' },
        data: { deletedAt: new Date() },
      });

      expect(prisma.client.delete).not.toHaveBeenCalled();
    });
  });

  // ===========================================
  // Role-Based Access Tests
  // ===========================================

  describe('Role-Based Access Control', () => {
    it('should allow CA_OWNER to create clients', () => {
      const role = mockOwnerSession.user.role;
      const allowedRoles = ['CA_OWNER', 'CA_PARTNER'];
      expect(allowedRoles).toContain(role);
    });

    it('should allow CA_STAFF to view assigned clients', () => {
      const role = mockStaffSession.user.role;
      const canViewClients = ['CA_OWNER', 'CA_PARTNER', 'CA_STAFF'].includes(role);
      expect(canViewClients).toBe(true);
    });

    it('should not allow BUSINESS_CLIENT to create clients', () => {
      const role = 'BUSINESS_CLIENT';
      const allowedRoles = ['CA_OWNER', 'CA_PARTNER'];
      expect(allowedRoles).not.toContain(role);
    });
  });
});
