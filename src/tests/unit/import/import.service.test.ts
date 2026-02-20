// ===========================================
// Import Module - Unit Tests
// ===========================================
// Tests for import validation and business logic
// ===========================================

import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock dependencies
vi.mock('@/lib/prisma', () => ({
  prisma: {
    importJob: {
      create: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    importError: {
      createMany: vi.fn(),
    },
    client: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
    firmMember: {
      findMany: vi.fn(),
    },
    gSTReturn: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    clientAssignment: {
      create: vi.fn(),
    },
    $transaction: vi.fn((fn) => fn({
      client: {
        create: vi.fn().mockResolvedValue({ id: 'test-client-id' }),
      },
      clientAssignment: {
        create: vi.fn(),
      },
    })),
  },
}));

vi.mock('@/infrastructure/logging/logger', () => ({
  createLogger: () => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    child: () => ({
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    }),
  }),
}));

import {
  ClientImportRowSchema,
  ComplianceStatusRowSchema,
  CLIENT_IMPORT_COLUMNS,
  COMPLIANCE_UPDATE_COLUMNS,
  IMPORT_LIMITS,
  ImportErrorCode,
} from '@/domain/import/import.types';

import {
  canPerformImportAction,
  canAccessImportJob,
  canCancelImportJob,
  type ImportActor,
} from '@/domain/import/import.policy';

describe('Import Module - Unit Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ===========================================
  // Client Import Row Validation Tests
  // ===========================================

  describe('Client Import Row Validation', () => {
    it('should accept valid client import row', () => {
      const validRow = {
        clientName: 'ABC Trading Co.',
        gstin: '27AADCB2230M1Z5',
        filingType: 'MONTHLY',
        contactEmail: 'contact@abc.com',
        contactPhone: '9876543210',
        state: 'Maharashtra',
        pan: 'AADCB2230M',
      };

      const result = ClientImportRowSchema.safeParse(validRow);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.clientName).toBe('ABC Trading Co.');
        expect(result.data.gstin).toBe('27AADCB2230M1Z5');
      }
    });

    it('should accept row with only required fields', () => {
      const minimalRow = {
        clientName: 'Simple Client',
      };

      const result = ClientImportRowSchema.safeParse(minimalRow);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.clientName).toBe('Simple Client');
        expect(result.data.filingType).toBe('MONTHLY'); // Default
      }
    });

    it('should reject empty client name', () => {
      const invalidRow = {
        clientName: '',
      };

      const result = ClientImportRowSchema.safeParse(invalidRow);
      expect(result.success).toBe(false);
    });

    it('should reject invalid GSTIN format', () => {
      const invalidRow = {
        clientName: 'Test Client',
        gstin: 'INVALID-GSTIN',
      };

      const result = ClientImportRowSchema.safeParse(invalidRow);
      expect(result.success).toBe(false);
    });

    it('should accept valid GSTIN formats', () => {
      const validGSTINs = [
        '27AADCB2230M1Z5',
        '29AADCB2230N1Z6',
        '07AALCS2222P1Z1',
      ];

      validGSTINs.forEach((gstin) => {
        const result = ClientImportRowSchema.safeParse({
          clientName: 'Test',
          gstin,
        });
        expect(result.success).toBe(true);
      });
    });

    it('should convert GSTIN to uppercase', () => {
      const row = {
        clientName: 'Test',
        gstin: '27aadcb2230m1z5',
      };

      const result = ClientImportRowSchema.safeParse(row);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.gstin).toBe('27AADCB2230M1Z5');
      }
    });

    it('should reject invalid filing type', () => {
      const invalidRow = {
        clientName: 'Test',
        filingType: 'INVALID',
      };

      const result = ClientImportRowSchema.safeParse(invalidRow);
      expect(result.success).toBe(false);
    });

    it('should reject invalid email format', () => {
      const invalidRow = {
        clientName: 'Test',
        contactEmail: 'not-an-email',
      };

      const result = ClientImportRowSchema.safeParse(invalidRow);
      expect(result.success).toBe(false);
    });

    it('should accept empty optional fields', () => {
      const row = {
        clientName: 'Test Client',
        gstin: '',
        contactEmail: undefined,
      };

      const result = ClientImportRowSchema.safeParse(row);
      expect(result.success).toBe(true);
    });
  });

  // ===========================================
  // Compliance Status Row Validation Tests
  // ===========================================

  describe('Compliance Status Row Validation', () => {
    it('should accept valid compliance status row', () => {
      const validRow = {
        clientIdentifier: 'ABC Trading',
        period: '2024-01',
        returnType: 'GSTR3B',
        status: 'FILED',
        filedDate: '2024-02-15',
        arn: 'AA0000000000001',
      };

      const result = ComplianceStatusRowSchema.safeParse(validRow);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.period).toBe('2024-01');
        expect(result.data.returnType).toBe('GSTR3B');
      }
    });

    it('should accept GSTIN as client identifier', () => {
      const row = {
        clientIdentifier: '27AADCB2230M1Z5',
        period: '2024-01',
        returnType: 'GSTR1',
        status: 'DRAFT',
      };

      const result = ComplianceStatusRowSchema.safeParse(row);
      expect(result.success).toBe(true);
    });

    it('should reject invalid period format', () => {
      const invalidPeriods = ['2024-1', '24-01', 'January 2024', '01/2024'];

      invalidPeriods.forEach((period) => {
        const result = ComplianceStatusRowSchema.safeParse({
          clientIdentifier: 'Test',
          period,
          returnType: 'GSTR3B',
          status: 'FILED',
        });
        expect(result.success).toBe(false);
      });
    });

    it('should reject invalid return type', () => {
      const result = ComplianceStatusRowSchema.safeParse({
        clientIdentifier: 'Test',
        period: '2024-01',
        returnType: 'GSTR99',
        status: 'FILED',
      });
      expect(result.success).toBe(false);
    });

    it('should reject invalid status', () => {
      const result = ComplianceStatusRowSchema.safeParse({
        clientIdentifier: 'Test',
        period: '2024-01',
        returnType: 'GSTR3B',
        status: 'INVALID',
      });
      expect(result.success).toBe(false);
    });

    it('should accept all valid return types', () => {
      const returnTypes = ['GSTR1', 'GSTR3B', 'GSTR9', 'GSTR9C'];

      returnTypes.forEach((returnType) => {
        const result = ComplianceStatusRowSchema.safeParse({
          clientIdentifier: 'Test',
          period: '2024-01',
          returnType,
          status: 'DRAFT',
        });
        expect(result.success).toBe(true);
      });
    });

    it('should accept all valid statuses', () => {
      const statuses = ['DRAFT', 'PREPARED', 'FILED'];

      statuses.forEach((status) => {
        const result = ComplianceStatusRowSchema.safeParse({
          clientIdentifier: 'Test',
          period: '2024-01',
          returnType: 'GSTR3B',
          status,
        });
        expect(result.success).toBe(true);
      });
    });
  });

  // ===========================================
  // Column Mapping Configuration Tests
  // ===========================================

  describe('Column Mapping Configuration', () => {
    it('should have required columns defined for client import', () => {
      expect(CLIENT_IMPORT_COLUMNS.required).toContain('clientName');
    });

    it('should have aliases for all client import columns', () => {
      const allColumns = [...CLIENT_IMPORT_COLUMNS.required, ...CLIENT_IMPORT_COLUMNS.optional];
      
      allColumns.forEach((col) => {
        expect(CLIENT_IMPORT_COLUMNS.aliases[col]).toBeDefined();
        expect(Array.isArray(CLIENT_IMPORT_COLUMNS.aliases[col])).toBe(true);
        expect(CLIENT_IMPORT_COLUMNS.aliases[col].length).toBeGreaterThan(0);
      });
    });

    it('should have required columns defined for compliance update', () => {
      expect(COMPLIANCE_UPDATE_COLUMNS.required).toContain('clientIdentifier');
      expect(COMPLIANCE_UPDATE_COLUMNS.required).toContain('period');
      expect(COMPLIANCE_UPDATE_COLUMNS.required).toContain('returnType');
      expect(COMPLIANCE_UPDATE_COLUMNS.required).toContain('status');
    });

    it('should have aliases for all compliance update columns', () => {
      const allColumns = [...COMPLIANCE_UPDATE_COLUMNS.required, ...COMPLIANCE_UPDATE_COLUMNS.optional];
      
      allColumns.forEach((col) => {
        expect(COMPLIANCE_UPDATE_COLUMNS.aliases[col]).toBeDefined();
        expect(Array.isArray(COMPLIANCE_UPDATE_COLUMNS.aliases[col])).toBe(true);
      });
    });
  });

  // ===========================================
  // Import Limits Tests
  // ===========================================

  describe('Import Limits', () => {
    it('should have reasonable max file size', () => {
      expect(IMPORT_LIMITS.maxFileSizeMb).toBeGreaterThanOrEqual(1);
      expect(IMPORT_LIMITS.maxFileSizeMb).toBeLessThanOrEqual(50);
    });

    it('should have reasonable max rows', () => {
      expect(IMPORT_LIMITS.maxRows).toBeGreaterThanOrEqual(100);
      expect(IMPORT_LIMITS.maxRows).toBeLessThanOrEqual(10000);
    });

    it('should have allowed file types', () => {
      expect(IMPORT_LIMITS.allowedExtensions).toContain('.xlsx');
      expect(IMPORT_LIMITS.allowedExtensions).toContain('.csv');
    });

    it('should have background processing threshold', () => {
      expect(IMPORT_LIMITS.backgroundProcessingThreshold).toBeLessThan(IMPORT_LIMITS.maxRows);
    });
  });

  // ===========================================
  // Import Policy Tests
  // ===========================================

  describe('Import Policy - Permission Checks', () => {
    // Using actual firm role names from the application
    const ownerActor: ImportActor = { userId: 'user1', firmId: 'firm1', role: 'CA_OWNER' };
    const adminActor: ImportActor = { userId: 'user2', firmId: 'firm1', role: 'CA_PARTNER' };
    const managerActor: ImportActor = { userId: 'user3', firmId: 'firm1', role: 'CA_STAFF' };
    const viewerActor: ImportActor = { userId: 'user5', firmId: 'firm1', role: 'BUSINESS_CLIENT' };

    describe('CLIENT_BULK_IMPORT permissions', () => {
      it('should allow CA_OWNER to upload', () => {
        expect(canPerformImportAction(ownerActor, 'CLIENT_BULK_IMPORT', 'upload')).toBe(true);
      });

      it('should allow CA_PARTNER to upload', () => {
        expect(canPerformImportAction(adminActor, 'CLIENT_BULK_IMPORT', 'upload')).toBe(true);
      });

      it('should allow CA_STAFF to upload', () => {
        expect(canPerformImportAction(managerActor, 'CLIENT_BULK_IMPORT', 'upload')).toBe(true);
      });

      it('should deny BUSINESS_CLIENT from uploading', () => {
        expect(canPerformImportAction(viewerActor, 'CLIENT_BULK_IMPORT', 'upload')).toBe(false);
      });

      it('should only allow CA_OWNER and CA_PARTNER to confirm', () => {
        expect(canPerformImportAction(ownerActor, 'CLIENT_BULK_IMPORT', 'confirm')).toBe(true);
        expect(canPerformImportAction(adminActor, 'CLIENT_BULK_IMPORT', 'confirm')).toBe(true);
        expect(canPerformImportAction(managerActor, 'CLIENT_BULK_IMPORT', 'confirm')).toBe(false);
        expect(canPerformImportAction(viewerActor, 'CLIENT_BULK_IMPORT', 'confirm')).toBe(false);
      });
    });

    describe('COMPLIANCE_STATUS_UPDATE permissions', () => {
      it('should allow CA_STAFF to upload compliance updates', () => {
        expect(canPerformImportAction(managerActor, 'COMPLIANCE_STATUS_UPDATE', 'upload')).toBe(true);
      });

      it('should not allow BUSINESS_CLIENT to upload compliance updates', () => {
        expect(canPerformImportAction(viewerActor, 'COMPLIANCE_STATUS_UPDATE', 'upload')).toBe(false);
      });

      it('should allow CA_STAFF to confirm compliance updates', () => {
        expect(canPerformImportAction(managerActor, 'COMPLIANCE_STATUS_UPDATE', 'confirm')).toBe(true);
      });
    });
  });

  describe('Import Policy - Job Access', () => {
    it('should allow access to jobs in same firm', () => {
      const actor: ImportActor = { userId: 'user1', firmId: 'firm1', role: 'CA_PARTNER' };
      const job = { jobId: 'job1', firmId: 'firm1', uploadedById: 'user2' };
      
      expect(canAccessImportJob(actor, job)).toBe(true);
    });

    it('should deny access to jobs in different firm', () => {
      const actor: ImportActor = { userId: 'user1', firmId: 'firm1', role: 'CA_PARTNER' };
      const job = { jobId: 'job1', firmId: 'firm2', uploadedById: 'user1' };
      
      expect(canAccessImportJob(actor, job)).toBe(false);
    });

    it('should deny BUSINESS_CLIENT access to jobs', () => {
      const actor: ImportActor = { userId: 'user1', firmId: 'firm1', role: 'BUSINESS_CLIENT' };
      const job = { jobId: 'job1', firmId: 'firm1', uploadedById: 'user1' };
      
      expect(canAccessImportJob(actor, job)).toBe(false);
    });
  });

  describe('Import Policy - Cancel Permission', () => {
    it('should allow CA_OWNER to cancel any job', () => {
      const actor: ImportActor = { userId: 'user1', firmId: 'firm1', role: 'CA_OWNER' };
      const job = { jobId: 'job1', firmId: 'firm1', uploadedById: 'user2' };
      
      expect(canCancelImportJob(actor, job)).toBe(true);
    });

    it('should allow CA_PARTNER to cancel any job', () => {
      const actor: ImportActor = { userId: 'user1', firmId: 'firm1', role: 'CA_PARTNER' };
      const job = { jobId: 'job1', firmId: 'firm1', uploadedById: 'user2' };
      
      expect(canCancelImportJob(actor, job)).toBe(true);
    });

    it('should allow user to cancel their own job', () => {
      const actor: ImportActor = { userId: 'user1', firmId: 'firm1', role: 'CA_STAFF' };
      const job = { jobId: 'job1', firmId: 'firm1', uploadedById: 'user1' };
      
      expect(canCancelImportJob(actor, job)).toBe(true);
    });

    it('should deny CA_STAFF from cancelling others jobs', () => {
      const actor: ImportActor = { userId: 'user1', firmId: 'firm1', role: 'CA_STAFF' };
      const job = { jobId: 'job1', firmId: 'firm1', uploadedById: 'user2' };
      
      expect(canCancelImportJob(actor, job)).toBe(false);
    });
  });

  // ===========================================
  // Error Code Tests
  // ===========================================

  describe('Import Error Codes', () => {
    it('should have all expected error codes defined', () => {
      const expectedCodes = [
        'INVALID_FILE_TYPE',
        'FILE_TOO_LARGE',
        'MISSING_REQUIRED_COLUMN',
        'MISSING_REQUIRED_FIELD',
        'INVALID_GSTIN_FORMAT',
        'DUPLICATE_GSTIN_IN_FILE',
        'DUPLICATE_GSTIN_IN_DB',
        'INVALID_FILING_TYPE',
        'INVALID_EMAIL_FORMAT',
        'STAFF_NOT_FOUND',
        'CLIENT_NOT_FOUND',
      ];

      expectedCodes.forEach((code) => {
        expect(ImportErrorCode[code as keyof typeof ImportErrorCode]).toBeDefined();
      });
    });
  });
});
