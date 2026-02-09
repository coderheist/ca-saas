// ===========================================
// Identity Module - Membership Service
// ===========================================
// Core business logic for firm membership management
// ===========================================

import { prisma } from '@/lib/prisma';
import { logger } from '@/infrastructure/logging/logger';
import { enforceCanInviteMember, getDefaultPermissions } from './role.policy';
import {
  InviteMemberInput,
  InviteMemberResult,
  FirmRole,
  FirmRoleEnum,
  FirmMember,
  CurrentUserResult,
  FirmNotFoundError,
} from './identity.types';

// ===========================================
// Member Invitation
// ===========================================

/**
 * Invite a new member to a firm
 * 
 * Business Rules:
 * - Only CA_OWNER and CA_PARTNER can invite members
 * - Cannot invite existing members (idempotent - return existing)
 * - New users are created if they don't exist
 */
export async function inviteMember(
  firmId: string,
  actorRole: FirmRole,
  input: InviteMemberInput,
  correlationId: string
): Promise<InviteMemberResult> {
  const log = logger.child({
    module: 'identity',
    action: 'INVITE_MEMBER',
    firmId,
    correlationId,
  });

  log.info({ email: input.email, role: input.role }, 'Inviting member');

  // Enforce permission
  enforceCanInviteMember(actorRole);

  // Check if firm exists
  const firm = await prisma.firm.findFirst({
    where: { id: firmId },
  });

  if (!firm) {
    throw new FirmNotFoundError(firmId);
  }

  // Find or create user by email
  let user = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (!user) {
    // Create a new user (they'll need to complete signup)
    user = await prisma.user.create({
      data: {
        email: input.email,
      },
    });
    log.info({ userId: user.id }, 'Created new user for invitation');
  }

  // Check for existing active membership
  const existingMember = await prisma.firmMember.findUnique({
    where: {
      firmId_userId: {
        firmId,
        userId: user.id,
      },
    },
  });

  if (existingMember && existingMember.isActive) {
    log.info({ memberId: existingMember.id }, 'User is already a member');
    
    return {
      memberId: existingMember.id,
      email: input.email,
      role: existingMember.role as FirmRole,
      invitedAt: existingMember.invitedAt,
    };
  }

  // Get permissions (custom or default)
  const defaultPerms = getDefaultPermissions(input.role as FirmRole);
  const permissions = {
    ...defaultPerms,
    ...input.permissions,
  };

  // Create or update membership
  let member;
  if (existingMember) {
    member = await prisma.firmMember.update({
      where: { id: existingMember.id },
      data: {
        role: input.role,
        isActive: false, // Will be activated when user accepts invite
        canManageClients: permissions.canManageClients,
        canManageCompliance: permissions.canManageCompliance,
        canViewReports: permissions.canViewReports,
        canManageBilling: permissions.canManageBilling,
        canInviteMembers: permissions.canInviteMembers,
        invitedAt: new Date(),
      },
    });
  } else {
    member = await prisma.firmMember.create({
      data: {
        firmId,
        userId: user.id,
        role: input.role,
        isActive: false, // Will be activated when user accepts invite
        canManageClients: permissions.canManageClients,
        canManageCompliance: permissions.canManageCompliance,
        canViewReports: permissions.canViewReports,
        canManageBilling: permissions.canManageBilling,
        canInviteMembers: permissions.canInviteMembers,
      },
    });
  }

  log.info({ memberId: member.id }, 'Member invited successfully');

  // TODO: Send invitation email via email service

  return {
    memberId: member.id,
    email: input.email,
    role: member.role as FirmRole,
    invitedAt: member.invitedAt,
  };
}

// ===========================================
// Member Queries
// ===========================================

/**
 * Get current user's information including firm context
 */
export async function getCurrentUser(
  userId: string,
  correlationId: string
): Promise<CurrentUserResult | null> {
  const log = logger.child({
    module: 'identity',
    action: 'GET_CURRENT_USER',
    userId,
    correlationId,
  });

  log.debug('Fetching current user');

  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    log.warn('User not found');
    return null;
  }

  // Get active membership
  const membership = await prisma.firmMember.findFirst({
    where: {
      userId,
      isActive: true,
    },
    include: {
      firm: {
        select: {
          id: true,
          name: true,
        },
      },
    },
    orderBy: {
      createdAt: 'desc',
    },
  });

  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    firmId: membership?.firmId ?? null,
    firmName: membership?.firm.name ?? null,
    role: (membership?.role as FirmRole) ?? null,
    permissions: membership
      ? {
          canManageClients: membership.canManageClients,
          canManageCompliance: membership.canManageCompliance,
          canViewReports: membership.canViewReports,
          canManageBilling: membership.canManageBilling,
          canInviteMembers: membership.canInviteMembers,
        }
      : null,
  };
}

/**
 * Get membership by user and firm
 */
export async function getMembership(
  userId: string,
  firmId: string,
  correlationId: string
): Promise<FirmMember | null> {
  const log = logger.child({
    module: 'identity',
    action: 'GET_MEMBERSHIP',
    userId,
    firmId,
    correlationId,
  });

  log.debug('Fetching membership');

  const membership = await prisma.firmMember.findUnique({
    where: {
      firmId_userId: {
        firmId,
        userId,
      },
    },
  });

  if (!membership || !membership.isActive) {
    return null;
  }

  return {
    id: membership.id,
    firmId: membership.firmId,
    userId: membership.userId,
    role: membership.role as FirmRole,
    isActive: membership.isActive,
    invitedAt: membership.invitedAt,
    joinedAt: membership.joinedAt,
    createdAt: membership.createdAt,
    deletedAt: null,
  };
}

/**
 * Get all members of a firm
 */
export async function getFirmMembers(
  firmId: string,
  correlationId: string
): Promise<Array<FirmMember & { user: { email: string; name: string | null } }>> {
  const log = logger.child({
    module: 'identity',
    action: 'GET_FIRM_MEMBERS',
    firmId,
    correlationId,
  });

  log.debug('Fetching firm members');

  const members = await prisma.firmMember.findMany({
    where: {
      firmId,
      isActive: true,
    },
    include: {
      user: {
        select: {
          email: true,
          name: true,
        },
      },
    },
    orderBy: {
      createdAt: 'asc',
    },
  });

  return members.map((m) => ({
    id: m.id,
    firmId: m.firmId,
    userId: m.userId,
    role: m.role as FirmRole,
    isActive: m.isActive,
    invitedAt: m.invitedAt,
    joinedAt: m.joinedAt,
    createdAt: m.createdAt,
    deletedAt: null,
    user: {
      email: m.user.email,
      name: m.user.name,
    },
  }));
}

/**
 * Accept an invitation and activate membership
 */
export async function acceptInvitation(
  userId: string,
  firmId: string,
  correlationId: string
): Promise<FirmMember> {
  const log = logger.child({
    module: 'identity',
    action: 'ACCEPT_INVITATION',
    userId,
    firmId,
    correlationId,
  });

  log.info('Accepting invitation');

  const membership = await prisma.firmMember.findUnique({
    where: {
      firmId_userId: {
        firmId,
        userId,
      },
    },
  });

  if (!membership) {
    const { UserNotFoundError } = await import('./identity.types');
    throw new UserNotFoundError(userId);
  }

  const updated = await prisma.firmMember.update({
    where: { id: membership.id },
    data: {
      isActive: true,
      joinedAt: new Date(),
    },
  });

  log.info({ memberId: updated.id }, 'Invitation accepted');

  return {
    id: updated.id,
    firmId: updated.firmId,
    userId: updated.userId,
    role: updated.role as FirmRole,
    isActive: updated.isActive,
    invitedAt: updated.invitedAt,
    joinedAt: updated.joinedAt,
    createdAt: updated.createdAt,
    deletedAt: null,
  };
}

/**
 * Remove a member from a firm (deactivate)
 */
export async function removeMember(
  memberId: string,
  actorRole: FirmRole,
  correlationId: string
): Promise<void> {
  const log = logger.child({
    module: 'identity',
    action: 'REMOVE_MEMBER',
    memberId,
    correlationId,
  });

  log.info('Removing member');

  const member = await prisma.firmMember.findUnique({
    where: { id: memberId },
  });

  if (!member || !member.isActive) {
    const { UserNotFoundError } = await import('./identity.types');
    throw new UserNotFoundError(memberId);
  }

  // Check if actor can remove this member
  const { canRemoveMember } = await import('./role.policy');
  if (!canRemoveMember(actorRole, member.role as FirmRole)) {
    const { ForbiddenError } = await import('./identity.types');
    throw new ForbiddenError('Cannot remove a member with equal or higher role');
  }

  await prisma.firmMember.update({
    where: { id: memberId },
    data: {
      isActive: false,
    },
  });

  log.info('Member removed');
}
