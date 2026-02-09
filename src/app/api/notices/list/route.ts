// ===========================================
// API Route - Notice List
// ===========================================
// GET /api/notices/list - List all notices with filters
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import { prisma } from '@/lib/prisma';
import { listNotices, ListNoticesQuery } from '@/domain/notice';
import { v4 as uuidv4 } from 'uuid';

export const GET = withAuth(async (request, { auth }) => {
  const correlationId = uuidv4();

  try {
    const { searchParams } = new URL(request.url);

    // Build query from params
    const query: ListNoticesQuery = {
      clientId: searchParams.get('clientId') || undefined,
      status: (searchParams.get('status') as any) || undefined,
      department: (searchParams.get('department') as any) || undefined,
      search: searchParams.get('search') || undefined,
      page: parseInt(searchParams.get('page') || '1', 10),
      limit: Math.min(parseInt(searchParams.get('limit') || '20', 10), 100), // Max 100
    };

    // Get assigned clients for staff role
    let assignedClientIds: string[] = [];
    let ownClientId: string | undefined;

    if (auth.firmRole === 'CA_STAFF') {
      // Get assigned client IDs for this staff member
      const assignments = await prisma.clientAssignment.findMany({
        where: {
          firmMember: {
            userId: auth.userId,
            firmId: auth.firmId,
          },
          deletedAt: null,
        },
        select: { clientId: true },
      });
      assignedClientIds = assignments.map(a => a.clientId);
    } else if (auth.firmRole === 'BUSINESS_CLIENT') {
      // Get the client ID for this business user
      const client = await prisma.client.findFirst({
        where: {
          firmId: auth.firmId,
          portalUserId: auth.userId,
          deletedAt: null,
        },
        select: { id: true },
      });
      ownClientId = client?.id;
    }

    // List notices with access control
    const result = await listNotices(
      auth.firmId,
      auth.firmRole as any,
      query,
      assignedClientIds,
      ownClientId,
      correlationId
    );

    return NextResponse.json({
      success: true,
      data: result.notices.map(notice => ({
        id: notice.id,
        title: notice.title,
        noticeType: notice.noticeType,
        department: notice.department,
        status: notice.status,
        referenceNumber: notice.referenceNumber,
        dueDate: notice.dueDate,
        receivedDate: notice.receivedDate,
        originalFileName: notice.originalFileName,
        hasAnalysis: false, // Will be enriched below if needed
        client: {
          id: notice.client.id,
          businessName: notice.client.businessName,
          gstin: notice.client.gstin,
        },
        createdAt: notice.createdAt,
      })),
      meta: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        hasMore: result.hasMore,
        correlationId,
      },
    });
  } catch (error) {
    console.error('Error listing notices:', error);

    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'LIST_ERROR',
          message: error instanceof Error ? error.message : 'Failed to list notices',
        },
        meta: { correlationId },
      },
      { status: 500 }
    );
  }
}, { requiredPermission: 'notices.view' });
