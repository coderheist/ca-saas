// ===========================================
// Test Utilities - Mock Factories & Helpers
// ===========================================
// Reusable test utilities for CAFlow tests
// ===========================================

import { vi } from 'vitest';

// ===========================================
// Mock Data Factories
// ===========================================

export interface MockUser {
  id: string;
  email: string;
  name: string | null;
  role: 'CA_OWNER' | 'CA_PARTNER' | 'CA_STAFF' | 'BUSINESS_CLIENT';
  firmId: string;
}

export interface MockSession {
  user: MockUser;
  expires: string;
}

export interface MockClient {
  id: string;
  firmId: string;
  businessName: string;
  gstin: string | null;
  pan: string;
  filingFrequency: 'MONTHLY' | 'QUARTERLY' | 'NA';
  status: 'ACTIVE' | 'ONHOLD' | 'INACTIVE';
  entityType: string;
  contactPerson: string;
  email: string;
  phone: string;
  state: string;
  createdAt: Date;
  deletedAt: Date | null;
}

export interface MockComplianceTask {
  id: string;
  firmId: string;
  clientId: string;
  type: string;
  title: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  dueDate: Date | null;
  assigneeId: string | null;
  createdAt: Date;
  deletedAt: Date | null;
}

export interface MockGSTReturn {
  id: string;
  firmId: string;
  clientId: string;
  returnType: 'GSTR1' | 'GSTR3B' | 'GSTR9' | 'GSTR9C';
  period: string;
  financialYear: string;
  status: 'DRAFT' | 'PREPARED' | 'FILED';
  dueDate: Date;
  filedAt: Date | null;
  filedBy: string | null;
  arn: string | null;
  createdAt: Date;
  deletedAt: Date | null;
}

export interface MockNotice {
  id: string;
  firmId: string;
  clientId: string;
  noticeNumber: string;
  noticeType: string;
  department: string;
  subject: string;
  receivedDate: Date;
  dueDate: Date | null;
  status: 'PENDING' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  createdAt: Date;
  deletedAt: Date | null;
}

// ===========================================
// Factory Functions
// ===========================================

let idCounter = 1;

function generateId(prefix: string = 'mock'): string {
  return `${prefix}-${idCounter++}`;
}

export function createMockUser(overrides: Partial<MockUser> = {}): MockUser {
  return {
    id: generateId('user'),
    email: 'test@example.com',
    name: 'Test User',
    role: 'CA_OWNER',
    firmId: 'firm-123',
    ...overrides,
  };
}

export function createMockSession(overrides: Partial<MockSession> = {}): MockSession {
  return {
    user: createMockUser(overrides.user),
    expires: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    ...overrides,
  };
}

export function createMockClient(overrides: Partial<MockClient> = {}): MockClient {
  return {
    id: generateId('client'),
    firmId: 'firm-123',
    businessName: 'Test Company Pvt Ltd',
    gstin: '27AADCB2230M1Z5',
    pan: 'AADCB2230M',
    filingFrequency: 'MONTHLY',
    status: 'ACTIVE',
    entityType: 'PRIVATE_LIMITED',
    contactPerson: 'John Doe',
    email: 'contact@testcompany.com',
    phone: '9999999999',
    state: 'Maharashtra',
    createdAt: new Date(),
    deletedAt: null,
    ...overrides,
  };
}

export function createMockComplianceTask(
  overrides: Partial<MockComplianceTask> = {}
): MockComplianceTask {
  return {
    id: generateId('task'),
    firmId: 'firm-123',
    clientId: 'client-123',
    type: 'GSTR1_FILING',
    title: 'GSTR-1 Filing for January 2025',
    status: 'PENDING',
    priority: 'MEDIUM',
    dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    assigneeId: null,
    createdAt: new Date(),
    deletedAt: null,
    ...overrides,
  };
}

export function createMockGSTReturn(overrides: Partial<MockGSTReturn> = {}): MockGSTReturn {
  return {
    id: generateId('return'),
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
    ...overrides,
  };
}

export function createMockNotice(overrides: Partial<MockNotice> = {}): MockNotice {
  return {
    id: generateId('notice'),
    firmId: 'firm-123',
    clientId: 'client-123',
    noticeNumber: 'GST/2025/001',
    noticeType: 'SCRUTINY',
    department: 'GST',
    subject: 'GSTR-3B Discrepancy Notice',
    receivedDate: new Date(),
    dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    status: 'PENDING',
    createdAt: new Date(),
    deletedAt: null,
    ...overrides,
  };
}

// ===========================================
// Mock Helpers
// ===========================================

export function createMockPrisma() {
  return {
    client: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
    complianceTask: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
    gSTReturn: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
    notice: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
    subscription: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    firmMember: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
    },
    communicationLog: {
      create: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
    },
  };
}

export function createMockLogger() {
  return {
    child: vi.fn().mockReturnValue({
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
    }),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  };
}

// ===========================================
// Date Helpers
// ===========================================

export function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

export function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

export function formatPeriod(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function getFinancialYear(date: Date): string {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  if (month >= 4) {
    return `${year}-${String(year + 1).slice(2)}`;
  }
  return `${year - 1}-${String(year).slice(2)}`;
}

// ===========================================
// Validation Helpers
// ===========================================

export const VALID_GSTIN_EXAMPLES = [
  '27AADCB2230M1Z5',
  '29AADCB2230N1Z6',
  '07AALCS2222P1Z1',
  '36AAECI6302P1Z9',
  '09AABCU9603R1ZM',
];

export const INVALID_GSTIN_EXAMPLES = [
  '27AADCB2230M1Z',    // Too short
  '27AADCB2230M1Z55',  // Too long
  'ABCDEFGHIJKLMNO',   // Wrong format
  '27AADC22230M1Z5',   // Invalid structure
];

export const VALID_PAN_EXAMPLES = [
  'AADCB2230M',
  'AALCS2222P',
  'AAECI6302P',
  'AABCU9603R',
];

// ===========================================
// Role Helpers
// ===========================================

export const ROLE_HIERARCHY = {
  CA_OWNER: 100,
  CA_PARTNER: 80,
  CA_STAFF: 50,
  BUSINESS_CLIENT: 20,
} as const;

export function hasPermission(
  userRole: keyof typeof ROLE_HIERARCHY,
  requiredRole: keyof typeof ROLE_HIERARCHY
): boolean {
  return ROLE_HIERARCHY[userRole] >= ROLE_HIERARCHY[requiredRole];
}

export function canAccessDashboard(role: string): boolean {
  return ['CA_OWNER', 'CA_PARTNER', 'CA_STAFF'].includes(role);
}

export function canManageClients(role: string): boolean {
  return ['CA_OWNER', 'CA_PARTNER'].includes(role);
}

export function canAccessBilling(role: string): boolean {
  return role === 'CA_OWNER';
}

// ===========================================
// Reset Helpers
// ===========================================

export function resetIdCounter(): void {
  idCounter = 1;
}
