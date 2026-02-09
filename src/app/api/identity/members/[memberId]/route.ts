// ===========================================
// API Route: Member Management
// ===========================================
// GET /api/identity/members/[memberId] - Get member details
// DELETE /api/identity/members/[memberId] - Remove member from firm
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { removeMember, getMembership, IdentityError } from '@/domain/identity';
import { canRemoveMember } from '@/domain/identity/role.policy';
import { requireAuthenticatedSession, getCorrelationId } from '@/infrastructure/auth/session';
import { isIdentityModuleEnabled } from '@/infrastructure/feature-flags/identity.flag';
import { logger } from '@/infrastructure/logging/logger';
import { prisma } from '@/lib/prisma';

// ===========================================
// GET - Get member details
// ===========================================
export async function GET(
  request: NextRequest,
  { params }: { params: { memberId: string } }
) {
  const correlationId = getCorrelationId();
  const { memberId } = params;
  const log = logger.child({
    module: 'identity',
    action: 'API_GET_MEMBER',
    memberId,
    correlationId,
  });

  try {
    // Check feature flag
    if (!isIdentityModuleEnabled()) {
      log.warn('Identity module disabled');
      return NextResponse.json(
        { error: 'Service temporarily unavailable' },
        { status: 503 }
      );
    }

    // Require authenticated session with firm
    const session = await requireAuthenticatedSession();
    log.info({ userId: session.userId, firmId: session.firmId }, 'Get member request');

    // Get the member - ensure they belong to the same firm
    const member = await prisma.firmMember.findFirst({
      where: {
        id: memberId,
        firmId: session.firmId,
        isActive: true,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    if (!member) {
      log.warn('Member not found');
      return NextResponse.json(
        { error: 'Member not found', code: 'MEMBER_NOT_FOUND' },
        { status: 404 }
      );
    }

    log.info({ memberId }, 'Member retrieved');

    return NextResponse.json({
      id: member.id,
      userId: member.userId,
      role: member.role,
      isActive: member.isActive,
      invitedAt: member.invitedAt,
      joinedAt: member.joinedAt,
      user: member.user,
      permissions: {
        canManageClients: member.canManageClients,
        canManageCompliance: member.canManageCompliance,
        canViewReports: member.canViewReports,
        canManageBilling: member.canManageBilling,
        canInviteMembers: member.canInviteMembers,
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'Authentication required') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (error instanceof Error && error.message === 'Firm association required') {
      return NextResponse.json(
        { error: 'You must be associated with a firm' },
        { status: 403 }
      );
    }

    log.error({ error }, 'Unexpected error getting member');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// ===========================================
// DELETE - Remove member from firm
// ===========================================
export async function DELETE(
  request: NextRequest,
  { params }: { params: { memberId: string } }
) {
  const correlationId = getCorrelationId();
  const { memberId } = params;
  const log = logger.child({
    module: 'identity',
    action: 'API_REMOVE_MEMBER',
    memberId,
    correlationId,
  });

  try {
    // Check feature flag
    if (!isIdentityModuleEnabled()) {
      log.warn('Identity module disabled');
      return NextResponse.json(
        { error: 'Service temporarily unavailable' },
        { status: 503 }
      );
    }

    // Require authenticated session with firm
    const session = await requireAuthenticatedSession();
    log.info({ userId: session.userId, firmId: session.firmId }, 'Remove member request');

    // Get the target member to validate
    const targetMember = await prisma.firmMember.findFirst({
      where: {
        id: memberId,
        firmId: session.firmId,
        isActive: true,
      },
    });

    if (!targetMember) {
      log.warn('Member not found');
      return NextResponse.json(
        { error: 'Member not found', code: 'MEMBER_NOT_FOUND' },
        { status: 404 }
      );
    }

    // Prevent removing yourself
    if (targetMember.userId === session.userId) {
      log.warn('Cannot remove yourself');
      return NextResponse.json(
        { error: 'You cannot remove yourself from the firm', code: 'CANNOT_REMOVE_SELF' },
        { status: 400 }
      );
    }

    // Check permission using role policy
    if (!canRemoveMember(session.role, targetMember.role as any)) {
      log.warn({ role: session.role, targetRole: targetMember.role }, 'Insufficient permission to remove member');
      return NextResponse.json(
        { error: 'You do not have permission to remove this member', code: 'FORBIDDEN' },
        { status: 403 }
      );
    }

    // Remove the member (deactivate)
    await removeMember(memberId, session.role, correlationId);

    log.info({ memberId }, 'Member removed successfully');

    return NextResponse.json({
      success: true,
      message: 'Member removed successfully',
    });
  } catch (error) {
    if (error instanceof IdentityError) {
      log.warn({ code: error.code, message: error.message }, 'Domain error');
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }

    if (error instanceof Error && error.message === 'Authentication required') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (error instanceof Error && error.message === 'Firm association required') {
      return NextResponse.json(
        { error: 'You must be associated with a firm' },
        { status: 403 }
      );
    }

    log.error({ error }, 'Unexpected error removing member');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
