// ===========================================
// Identity Module - Firm Service
// ===========================================
// Core business logic for firm management
// ===========================================

import { prisma } from '@/lib/prisma';
import { logger } from '@/infrastructure/logging/logger';
import {
  CreateFirmInput,
  CreateFirmResult,
  FirmRoleEnum,
  Firm,
} from './identity.types';

// ===========================================
// Firm Creation
// ===========================================

/**
 * Create a new firm for a user
 * 
 * Business Rules:
 * - A user can only own ONE firm
 * - If user already owns a firm, return existing firm (idempotent)
 * - User is automatically assigned CA_OWNER role
 */
export async function createFirm(
  userId: string,
  input: CreateFirmInput,
  correlationId: string
): Promise<CreateFirmResult> {
  const log = logger.child({ 
    module: 'identity', 
    action: 'CREATE_FIRM', 
    userId,
    correlationId 
  });

  log.info({ firmName: input.firmName }, 'Creating firm');

  // Check if user already owns a firm
  const existingFirm = await prisma.firm.findFirst({
    where: {
      ownerId: userId,
    },
  });

  if (existingFirm) {
    log.info({ firmId: existingFirm.id }, 'User already owns a firm, returning existing');
    
    return {
      firmId: existingFirm.id,
      firmName: existingFirm.name,
      slug: existingFirm.slug,
      role: FirmRoleEnum.CA_OWNER,
    };
  }

  // Generate slug from firm name
  const slug = await generateUniqueSlug(input.firmName);

  // Create firm and membership in a transaction
  const result = await prisma.$transaction(async (tx) => {
    // Create the firm
    const firm = await tx.firm.create({
      data: {
        name: input.firmName,
        slug,
        ownerId: userId,
      },
    });

    // Create CA_OWNER membership
    await tx.firmMember.create({
      data: {
        firmId: firm.id,
        userId,
        role: FirmRoleEnum.CA_OWNER,
        isActive: true,
        joinedAt: new Date(),
        canManageClients: true,
        canManageCompliance: true,
        canViewReports: true,
        canManageBilling: true,
        canInviteMembers: true,
      },
    });

    // Create default firm settings
    await tx.firmSettings.create({
      data: {
        firmId: firm.id,
      },
    });

    return firm;
  });

  log.info({ firmId: result.id, slug: result.slug }, 'Firm created successfully');

  return {
    firmId: result.id,
    firmName: result.name,
    slug: result.slug,
    role: FirmRoleEnum.CA_OWNER,
  };
}

// ===========================================
// Firm Queries
// ===========================================

/**
 * Get firm by ID
 */
export async function getFirmById(
  firmId: string,
  correlationId: string
): Promise<Firm | null> {
  const log = logger.child({
    module: 'identity',
    action: 'GET_FIRM',
    firmId,
    correlationId,
  });

  log.debug('Fetching firm');

  const firm = await prisma.firm.findFirst({
    where: {
      id: firmId,
    },
  });

  if (!firm) {
    log.warn('Firm not found');
    return null;
  }

  return {
    id: firm.id,
    name: firm.name,
    slug: firm.slug,
    ownerId: firm.ownerId,
    createdAt: firm.createdAt,
    deletedAt: null, // Will be populated once schema is migrated
  };
}

/**
 * Get firm by owner ID
 */
export async function getFirmByOwnerId(
  ownerId: string,
  correlationId: string
): Promise<Firm | null> {
  const log = logger.child({
    module: 'identity',
    action: 'GET_FIRM_BY_OWNER',
    ownerId,
    correlationId,
  });

  log.debug('Fetching firm by owner');

  const firm = await prisma.firm.findFirst({
    where: {
      ownerId,
    },
  });

  if (!firm) {
    return null;
  }

  return {
    id: firm.id,
    name: firm.name,
    slug: firm.slug,
    ownerId: firm.ownerId,
    createdAt: firm.createdAt,
    deletedAt: null,
  };
}

/**
 * Get all firms a user is a member of
 */
export async function getUserFirms(
  userId: string,
  correlationId: string
): Promise<Array<Firm & { role: string }>> {
  const log = logger.child({
    module: 'identity',
    action: 'GET_USER_FIRMS',
    userId,
    correlationId,
  });

  log.debug('Fetching user firms');

  const memberships = await prisma.firmMember.findMany({
    where: {
      userId,
      isActive: true,
    },
    include: {
      firm: true,
    },
  });

  return memberships.map((m) => ({
    id: m.firm.id,
    name: m.firm.name,
    slug: m.firm.slug,
    ownerId: m.firm.ownerId,
    createdAt: m.firm.createdAt,
    deletedAt: null,
    role: m.role,
  }));
}

// ===========================================
// Helper Functions
// ===========================================

/**
 * Generate a unique URL-friendly slug from firm name
 */
async function generateUniqueSlug(firmName: string): Promise<string> {
  const baseSlug = firmName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .substring(0, 50);

  let slug = baseSlug;
  let counter = 1;

  while (true) {
    const existing = await prisma.firm.findUnique({
      where: { slug },
    });

    if (!existing) {
      return slug;
    }

    slug = `${baseSlug}-${counter}`;
    counter++;

    if (counter > 100) {
      // Fallback to random suffix
      slug = `${baseSlug}-${Date.now().toString(36)}`;
      break;
    }
  }

  return slug;
}
