// ===========================================
// API Route - Single Notice
// ===========================================
// GET /api/notices/[noticeId] - Get notice details
// PATCH /api/notices/[noticeId] - Update notice status
// DELETE /api/notices/[noticeId] - Soft delete notice
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import { prisma } from '@/lib/prisma';
import {
  getNotice,
  updateNoticeStatus,
  deleteNotice,
  NOTICE_DISCLAIMER,
} from '@/domain/notice';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';

// GET /api/notices/[noticeId] - Get notice with analysis
export const GET = withAuth(async (request, { params, auth }) => {
  const correlationId = uuidv4();
  const { noticeId } = params as { noticeId: string };

  try {
    // Get assigned clients for staff role
    let assignedClientIds: string[] = [];
    let ownClientId: string | undefined;

    if (auth.firmRole === 'CA_STAFF') {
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

    // Get notice with analysis
    const notice = await getNotice(
      auth.firmId,
      auth.firmRole as any,
      noticeId,
      assignedClientIds,
      ownClientId,
      correlationId
    );

    // Get the latest analysis if available
    const latestAnalysis = notice.analyses?.[0];

    return NextResponse.json({
      success: true,
      data: {
        id: notice.id,
        title: notice.title,
        noticeType: notice.noticeType,
        department: notice.department,
        source: notice.source,
        status: notice.status,
        referenceNumber: notice.referenceNumber,
        din: notice.din,
        assessmentYear: notice.assessmentYear,
        noticeDate: notice.noticeDate,
        receivedDate: notice.receivedDate,
        dueDate: notice.dueDate,
        originalFileName: notice.originalFileName,
        originalFileUrl: notice.originalFileUrl,
        hasExtractedText: !!notice.extractedText,
        textCharCount: notice.extractedText?.length || 0,
        notes: notice.notes,
        responseDate: notice.responseDate,
        responseFileUrl: notice.responseFileUrl,
        client: notice.client,
        // Analysis data (if available)
        analysis: latestAnalysis ? {
          id: latestAnalysis.id,
          summary: latestAnalysis.summary,
          sections: latestAnalysis.sections,
          deadlines: latestAnalysis.deadlines,
          actionChecklist: latestAnalysis.actionChecklist,
          keyPoints: latestAnalysis.keyPoints,
          riskLevel: latestAnalysis.riskLevel,
          aiModel: latestAnalysis.aiModel,
          createdAt: latestAnalysis.createdAt,
          passedGuardrails: latestAnalysis.passedGuardrails,
        } : null,
        analysisCount: notice.analyses?.length || 0,
        // Always include disclaimer when analysis is present
        disclaimer: latestAnalysis ? NOTICE_DISCLAIMER : undefined,
        createdAt: notice.createdAt,
        updatedAt: notice.updatedAt,
      },
      meta: {
        correlationId,
        canAnalyze: !!notice.extractedText,
      },
    });
  } catch (error) {
    console.error('Error getting notice:', error);

    if (error instanceof Error) {
      if (error.name === 'NoticeNotFoundError') {
        return NextResponse.json(
          {
            success: false,
            error: { code: 'NOT_FOUND', message: 'Notice not found' },
          },
          { status: 404 }
        );
      }
      if (error.name === 'UnauthorizedNoticeAccessError') {
        return NextResponse.json(
          {
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'You do not have access to this notice' },
          },
          { status: 403 }
        );
      }
    }

    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'FETCH_ERROR',
          message: error instanceof Error ? error.message : 'Failed to fetch notice',
        },
        meta: { correlationId },
      },
      { status: 500 }
    );
  }
}, { requiredPermission: 'notices.view' });

// PATCH /api/notices/[noticeId] - Update notice status
const UpdateStatusSchema = z.object({
  status: z.enum([
    'RECEIVED',
    'UNDER_REVIEW',
    'ACTION_REQUIRED',
    'RESPONSE_DRAFTED',
    'RESPONSE_SUBMITTED',
    'CLOSED',
    'ESCALATED',
  ]),
});

export const PATCH = withAuth(async (request, { params, auth }) => {
  const correlationId = uuidv4();
  const { noticeId } = params as { noticeId: string };

  try {
    const body = await request.json();
    const validation = UpdateStatusSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: validation.error.errors[0].message,
          },
        },
        { status: 400 }
      );
    }

    const updated = await updateNoticeStatus(
      auth.firmId,
      auth.userId,
      auth.firmRole as any,
      noticeId,
      validation.data.status,
      correlationId
    );

    return NextResponse.json({
      success: true,
      data: {
        id: updated.id,
        status: updated.status,
      },
      meta: { correlationId },
    });
  } catch (error) {
    console.error('Error updating notice:', error);

    if (error instanceof Error) {
      if (error.name === 'NoticeNotFoundError') {
        return NextResponse.json(
          {
            success: false,
            error: { code: 'NOT_FOUND', message: 'Notice not found' },
          },
          { status: 404 }
        );
      }
    }

    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'UPDATE_ERROR',
          message: error instanceof Error ? error.message : 'Failed to update notice',
        },
        meta: { correlationId },
      },
      { status: 500 }
    );
  }
}, { requiredPermission: 'notices.manage' });

// DELETE /api/notices/[noticeId] - Soft delete notice
export const DELETE = withAuth(async (request, { params, auth }) => {
  const correlationId = uuidv4();
  const { noticeId } = params as { noticeId: string };

  try {
    await deleteNotice(
      auth.firmId,
      auth.userId,
      auth.firmRole as any,
      noticeId,
      correlationId
    );

    return NextResponse.json({
      success: true,
      data: { deleted: true },
      meta: { correlationId },
    });
  } catch (error) {
    console.error('Error deleting notice:', error);

    if (error instanceof Error) {
      if (error.name === 'NoticeNotFoundError') {
        return NextResponse.json(
          {
            success: false,
            error: { code: 'NOT_FOUND', message: 'Notice not found' },
          },
          { status: 404 }
        );
      }
      if (error.name === 'UnauthorizedNoticeAccessError') {
        return NextResponse.json(
          {
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'You do not have permission to delete notices' },
          },
          { status: 403 }
        );
      }
    }

    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'DELETE_ERROR',
          message: error instanceof Error ? error.message : 'Failed to delete notice',
        },
        meta: { correlationId },
      },
      { status: 500 }
    );
  }
}, { requiredRole: 'CA_OWNER' });
