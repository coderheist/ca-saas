// ===========================================
// GST Reconciliation API Routes
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { withAuth } from '@/lib/auth-middleware';
import {
  performReconciliation,
  saveReconciliation,
  getClientReconciliations,
} from '@/services/gst-reconciliation.service';
import type { PurchaseRecord, GSTR2BRecord } from '@/types';
import { z } from 'zod';

// Validation schema for reconciliation request
const reconciliationSchema = z.object({
  clientId: z.string().min(1, 'Client ID is required'),
  period: z.string().regex(/^[A-Za-z]{3}-\d{4}$/, 'Period must be in format MMM-YYYY (e.g., Jan-2024)'),
  financialYear: z.string().regex(/^\d{4}-\d{2}$/, 'Financial year must be in format YYYY-YY'),
  purchaseRecords: z.array(
    z.object({
      invoiceNo: z.string(),
      invoiceDate: z.string(),
      supplierGstin: z.string(),
      supplierName: z.string().optional(),
      taxableValue: z.number(),
      igst: z.number(),
      cgst: z.number(),
      sgst: z.number(),
      totalTax: z.number(),
      totalValue: z.number(),
    })
  ),
  gstr2bRecords: z.array(
    z.object({
      invoiceNo: z.string(),
      invoiceDate: z.string(),
      supplierGstin: z.string(),
      supplierName: z.string().optional(),
      taxableValue: z.number(),
      igst: z.number(),
      cgst: z.number(),
      sgst: z.number(),
      totalTax: z.number(),
      totalValue: z.number(),
      itcAvailable: z.number(),
      itcType: z.string().optional(),
    })
  ),
  amountTolerance: z.number().min(0).max(100).optional(),
});

// POST /api/gst/reconciliation - Perform reconciliation
export const POST = withAuth(async (request, { auth }) => {
  try {
    const body = await request.json();

    // Validate input
    const validation = reconciliationSchema.safeParse(body);
    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid reconciliation data',
            details: validation.error.flatten(),
          },
        },
        { status: 400 }
      );
    }

    const { clientId, period, financialYear, purchaseRecords, gstr2bRecords, amountTolerance } =
      validation.data;

    // Verify client belongs to firm
    const client = await prisma.client.findFirst({
      where: {
        id: clientId,
        firmId: auth.firmId,
      },
    });

    if (!client) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'CLIENT_NOT_FOUND',
            message: 'Client not found or access denied',
          },
        },
        { status: 404 }
      );
    }

    // Perform reconciliation
    const result = await performReconciliation(
      auth.firmId,
      clientId,
      period,
      purchaseRecords as PurchaseRecord[],
      gstr2bRecords as GSTR2BRecord[],
      amountTolerance ? { amountTolerance } : undefined
    );

    // Save reconciliation to database
    const savedReconciliation = await saveReconciliation(
      auth.firmId,
      clientId,
      period,
      financialYear,
      result
    );

    // Log activity
    await prisma.activityLog.create({
      data: {
        firmId: auth.firmId,
        userId: auth.userId,
        action: 'gst.reconciliation.completed',
        entityType: 'GSTReconciliation',
        entityId: savedReconciliation.id,
        newValues: {
          clientName: client.businessName,
          period,
          matchedCount: result.summary.matchedCount,
          mismatchCount: result.summary.mismatchCount,
        },
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        id: savedReconciliation.id,
        ...result,
      },
    });
  } catch (error) {
    console.error('Error performing reconciliation:', error);
    return NextResponse.json(
      {
        success: false,
        error: { code: 'RECONCILIATION_ERROR', message: 'Failed to perform reconciliation' },
      },
      { status: 500 }
    );
  }
}, { requiredPermission: 'gst.reconciliation' });

// GET /api/gst/reconciliation - Get reconciliation history
export const GET = withAuth(async (request, { auth }) => {
  try {
    const { searchParams } = new URL(request.url);
    const clientId = searchParams.get('clientId');
    const period = searchParams.get('period');

    if (!clientId) {
      return NextResponse.json(
        {
          success: false,
          error: { code: 'MISSING_CLIENT', message: 'Client ID is required' },
        },
        { status: 400 }
      );
    }

    // Verify client belongs to firm
    const client = await prisma.client.findFirst({
      where: {
        id: clientId,
        firmId: auth.firmId,
      },
    });

    if (!client) {
      return NextResponse.json(
        {
          success: false,
          error: { code: 'CLIENT_NOT_FOUND', message: 'Client not found' },
        },
        { status: 404 }
      );
    }

    if (period) {
      // Get specific reconciliation
      const reconciliation = await prisma.gSTReconciliation.findFirst({
        where: {
          firmId: auth.firmId,
          clientId,
          period,
        },
      });

      return NextResponse.json({
        success: true,
        data: reconciliation,
      });
    }

    // Get reconciliation history
    const reconciliations = await getClientReconciliations(auth.firmId, clientId);

    return NextResponse.json({
      success: true,
      data: reconciliations,
    });
  } catch (error) {
    console.error('Error fetching reconciliations:', error);
    return NextResponse.json(
      {
        success: false,
        error: { code: 'FETCH_ERROR', message: 'Failed to fetch reconciliations' },
      },
      { status: 500 }
    );
  }
}, { requiredPermission: 'gst.reconciliation' });
