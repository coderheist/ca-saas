// ===========================================
// Client Module - Assignment Service
// ===========================================
// Staff assignment to clients
// ===========================================

import { prisma } from '@/lib/prisma';
import { logger } from '@/infrastructure/logging/logger';
import {
  StaffNotFoundError,
  StaffNotInFirmError,
  ClientNotFoundError,
} from './client.types';

// ===========================================
// Assign Staff to Client
// ===========================================

export async function assignStaffToClient(
  firmId: string,
  clientId: string,
  staffMemberId: string,
  correlationId: string
): Promise<{ assignmentId: string }> {
  const log = logger.child({
    module: 'client',
    action: 'ASSIGN_STAFF',
    firmId,
    clientId,
    staffMemberId,
    correlationId,
  });

  log.info('Assigning staff to client');

  // Verify client belongs to firm
  const client = await prisma.client.findFirst({
    where: {
      id: clientId,
      firmId,
      deletedAt: null,
    },
  });

  if (!client) {
    log.warn('Client not found or not in firm');
    throw new ClientNotFoundError(clientId);
  }

  // Verify staff member exists and belongs to firm
  const staffMember = await prisma.firmMember.findFirst({
    where: {
      id: staffMemberId,
      deletedAt: null,
    },
  });

  if (!staffMember) {
    log.warn('Staff member not found');
    throw new StaffNotFoundError(staffMemberId);
  }

  if (staffMember.firmId !== firmId) {
    log.warn('Staff member not in firm');
    throw new StaffNotInFirmError();
  }

  // Check for existing assignment (idempotent)
  const existingAssignment = await prisma.clientAssignment.findFirst({
    where: {
      clientId,
      firmMemberId: staffMemberId,
      deletedAt: null,
    },
  });

  if (existingAssignment) {
    log.info({ assignmentId: existingAssignment.id }, 'Assignment already exists');
    return { assignmentId: existingAssignment.id };
  }

  // Check for soft-deleted assignment and reactivate
  const deletedAssignment = await prisma.clientAssignment.findFirst({
    where: {
      clientId,
      firmMemberId: staffMemberId,
      deletedAt: { not: null },
    },
  });

  if (deletedAssignment) {
    const reactivated = await prisma.clientAssignment.update({
      where: { id: deletedAssignment.id },
      data: { deletedAt: null },
    });
    log.info({ assignmentId: reactivated.id }, 'Assignment reactivated');
    return { assignmentId: reactivated.id };
  }

  // Create new assignment
  const assignment = await prisma.clientAssignment.create({
    data: {
      clientId,
      firmMemberId: staffMemberId,
    },
  });

  log.info({ assignmentId: assignment.id }, 'Staff assigned to client');

  return { assignmentId: assignment.id };
}

// ===========================================
// Remove Staff Assignment
// ===========================================

export async function removeStaffAssignment(
  firmId: string,
  clientId: string,
  staffMemberId: string,
  correlationId: string
): Promise<void> {
  const log = logger.child({
    module: 'client',
    action: 'REMOVE_STAFF_ASSIGNMENT',
    firmId,
    clientId,
    staffMemberId,
    correlationId,
  });

  log.info('Removing staff assignment');

  // Verify client belongs to firm
  const client = await prisma.client.findFirst({
    where: {
      id: clientId,
      firmId,
      deletedAt: null,
    },
  });

  if (!client) {
    log.warn('Client not found or not in firm');
    throw new ClientNotFoundError(clientId);
  }

  // Soft delete the assignment
  await prisma.clientAssignment.updateMany({
    where: {
      clientId,
      firmMemberId: staffMemberId,
      deletedAt: null,
    },
    data: { deletedAt: new Date() },
  });

  log.info('Staff assignment removed');
}

// ===========================================
// Get Client Assignments
// ===========================================

export async function getClientAssignments(
  firmId: string,
  clientId: string,
  correlationId: string
): Promise<{ staffId: string; staffName: string; staffEmail: string }[]> {
  const log = logger.child({
    module: 'client',
    action: 'GET_CLIENT_ASSIGNMENTS',
    firmId,
    clientId,
    correlationId,
  });

  log.debug('Fetching client assignments');

  // Verify client belongs to firm
  const client = await prisma.client.findFirst({
    where: {
      id: clientId,
      firmId,
      deletedAt: null,
    },
  });

  if (!client) {
    throw new ClientNotFoundError(clientId);
  }

  const assignments = await prisma.clientAssignment.findMany({
    where: {
      clientId,
      deletedAt: null,
    },
    include: {
      firmMember: {
        include: {
          user: {
            select: { id: true, name: true, email: true },
          },
        },
      },
    },
  });

  return assignments.map((a) => ({
    staffId: a.firmMember.id,
    staffName: a.firmMember.user.name || 'Unknown',
    staffEmail: a.firmMember.user.email,
  }));
}

// ===========================================
// Get Firm Staff (for assignment dropdown)
// ===========================================

export async function getFirmStaff(
  firmId: string,
  correlationId: string
): Promise<{ id: string; name: string; email: string; role: string }[]> {
  const log = logger.child({
    module: 'client',
    action: 'GET_FIRM_STAFF',
    firmId,
    correlationId,
  });

  log.debug('Fetching firm staff');

  const members = await prisma.firmMember.findMany({
    where: {
      firmId,
      deletedAt: null,
      isActive: true,
    },
    include: {
      user: {
        select: { id: true, name: true, email: true },
      },
    },
  });

  return members.map((m) => ({
    id: m.id,
    name: m.user.name || 'Unknown',
    email: m.user.email,
    role: m.role,
  }));
}

// ===========================================
// Check User Has Access to Client
// ===========================================

export async function userHasAccessToClient(
  userId: string,
  firmId: string,
  clientId: string
): Promise<boolean> {
  // First check if client belongs to firm
  const client = await prisma.client.findFirst({
    where: {
      id: clientId,
      firmId,
      deletedAt: null,
    },
  });

  if (!client) {
    return false;
  }

  // Check if user has an assignment to this client
  const assignment = await prisma.clientAssignment.findFirst({
    where: {
      clientId,
      deletedAt: null,
      firmMember: {
        userId,
        firmId,
        deletedAt: null,
      },
    },
  });

  return !!assignment;
}
