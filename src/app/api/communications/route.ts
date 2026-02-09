// ===========================================
// Communication API - List Communications
// ===========================================
// GET /api/communications
// List communication history for a firm/client
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import { prisma } from '@/lib/prisma';
import { logger } from '@/infrastructure/logging/logger';
import { randomUUID } from 'crypto';

export const dynamic = 'force-dynamic';

export const GET = withAuth(async (request, { auth }) => {
  const correlationId = randomUUID();
  const log = logger.child({
    module: 'api',
    route: 'communications/list',
    correlationId,
  });

  try {
    const { searchParams } = new URL(request.url);
    const clientId = searchParams.get('clientId');
    const taskId = searchParams.get('taskId');
    const type = searchParams.get('type');
    const limit = parseInt(searchParams.get('limit') || '50');
    const offset = parseInt(searchParams.get('offset') || '0');

    // Use dynamic access since model may not exist yet
    const prismaAny = prisma as any;
    if (!prismaAny.communicationLog) {
      return NextResponse.json({
        data: [],
        pagination: { total: 0, limit, offset, hasMore: false },
      });
    }

    // Build query
    const where: any = {
      firmId: auth.firmId,
    };

    if (clientId) where.clientId = clientId;
    if (taskId) where.taskId = taskId;
    if (type) where.type = type;

    const [communications, total] = await Promise.all([
      prismaAny.communicationLog.findMany({
        where,
        orderBy: { sentAt: 'desc' },
        take: limit,
        skip: offset,
        include: {
          client: {
            select: { id: true, legalName: true, email: true },
          },
        },
      }),
      prismaAny.communicationLog.count({ where }),
    ]);

    log.info({ count: communications.length, total }, 'Communications listed');

    return NextResponse.json({
      data: communications.map((c: any) => ({
        id: c.id,
        type: c.type,
        channel: c.channel,
        status: c.status,
        subject: c.subject,
        sentAt: c.sentAt,
        deliveredAt: c.deliveredAt,
        failureReason: c.failureReason,
        client: c.client,
      })),
      pagination: {
        total,
        limit,
        offset,
        hasMore: offset + communications.length < total,
      },
    });
  } catch (error) {
    log.error({ error }, 'Failed to list communications');
    return NextResponse.json(
      { error: 'Failed to list communications' },
      { status: 500 }
    );
  }
});
