// ===========================================
// Clients API Routes
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { withAuth } from '@/lib/auth-middleware';
import { clientSchema } from '@/types';
import { checkClientLimit, incrementClientCount } from '@/services/subscription.service';
import { ClientStatus } from '@prisma/client';

// GET /api/clients - List all clients for the firm
export const GET = withAuth(async (request, { auth }) => {
  try {
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '20');
    const search = searchParams.get('search') || '';
    const status = searchParams.get('status') as ClientStatus | null;

    const skip = (page - 1) * limit;

    const whereClause = {
      firmId: auth.firmId,
      ...(status && { status }),
      ...(search && {
        OR: [
          { businessName: { contains: search, mode: 'insensitive' as const } },
          { tradeName: { contains: search, mode: 'insensitive' as const } },
          { gstin: { contains: search, mode: 'insensitive' as const } },
          { pan: { contains: search, mode: 'insensitive' as const } },
        ],
      }),
    };

    const [clients, total] = await Promise.all([
      prisma.client.findMany({
        where: whereClause,
        skip,
        take: limit,
        orderBy: { businessName: 'asc' },
        include: {
          _count: {
            select: {
              complianceTasks: {
                where: {
                  status: { in: ['PENDING', 'IN_PROGRESS'] },
                },
              },
              gstReturns: true,
              notices: true,
            },
          },
        },
      }),
      prisma.client.count({ where: whereClause }),
    ]);

    return NextResponse.json({
      success: true,
      data: clients,
      meta: {
        page,
        limit,
        total,
        hasMore: skip + clients.length < total,
      },
    });
  } catch (error) {
    console.error('Error fetching clients:', error);
    return NextResponse.json(
      { success: false, error: { code: 'FETCH_ERROR', message: 'Failed to fetch clients' } },
      { status: 500 }
    );
  }
}, { requiredPermission: 'clients.view' });

// POST /api/clients - Create a new client
export const POST = withAuth(async (request, { auth }) => {
  try {
    const body = await request.json();

    // Validate input
    const validation = clientSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid client data',
            details: validation.error.flatten(),
          },
        },
        { status: 400 }
      );
    }

    // Check client limit
    const limitCheck = await checkClientLimit(auth.firmId);
    if (!limitCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'LIMIT_EXCEEDED',
            message: limitCheck.reason,
            upgradeRequired: true,
          },
        },
        { status: 403 }
      );
    }

    // Check for duplicate PAN/GSTIN
    const existingClient = await prisma.client.findFirst({
      where: {
        firmId: auth.firmId,
        OR: [
          { pan: validation.data.pan },
          ...(validation.data.gstin ? [{ gstin: validation.data.gstin }] : []),
        ],
      },
    });

    if (existingClient) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'DUPLICATE_CLIENT',
            message: 'A client with this PAN or GSTIN already exists',
          },
        },
        { status: 409 }
      );
    }

    // Create client
    const client = await prisma.client.create({
      data: {
        firmId: auth.firmId,
        ...validation.data,
        entityType: validation.data.entityType as any,
        gstType: validation.data.gstType as any,
        filingFrequency: validation.data.filingFrequency as any,
      },
    });

    // Increment client count
    await incrementClientCount(auth.firmId);

    // Log activity
    await prisma.activityLog.create({
      data: {
        firmId: auth.firmId,
        userId: auth.userId,
        action: 'client.created',
        entityType: 'Client',
        entityId: client.id,
        newValues: { businessName: client.businessName, pan: client.pan },
      },
    });

    return NextResponse.json(
      { success: true, data: client },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error creating client:', error);
    return NextResponse.json(
      { success: false, error: { code: 'CREATE_ERROR', message: 'Failed to create client' } },
      { status: 500 }
    );
  }
}, { requiredPermission: 'clients.create' });
