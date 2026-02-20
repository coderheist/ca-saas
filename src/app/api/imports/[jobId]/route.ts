// ===========================================
// Import Job API - Specific Job Routes
// ===========================================
// GET /api/imports/[jobId] - Get import job details
// DELETE /api/imports/[jobId] - Cancel import job
// ===========================================

import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import {
  getImportJob,
  cancelImportJob,
  canAccessImportJob,
  canCancelImportJob,
  ImportJobNotFoundError,
  ImportJobInvalidStateError,
} from '@/domain/import';
import { logger } from '@/infrastructure/logging/logger';

// GET /api/imports/[jobId] - Get import job details
export const GET = withAuth(async (request, { params, auth }) => {
  try {
    const { jobId } = params as { jobId: string };

    const job = await getImportJob(jobId, auth.firmId);

    // Check access
    const canAccess = canAccessImportJob(
      { userId: auth.userId, firmId: auth.firmId, role: auth.firmRole },
      { jobId, firmId: job.firmId, uploadedById: job.uploadedById }
    );

    if (!canAccess) {
      return NextResponse.json(
        { success: false, error: { code: 'FORBIDDEN', message: 'Access denied' } },
        { status: 403 }
      );
    }

    return NextResponse.json({
      success: true,
      data: job,
    });

  } catch (error) {
    if (error instanceof ImportJobNotFoundError) {
      return NextResponse.json(
        { success: false, error: { code: 'NOT_FOUND', message: error.message } },
        { status: 404 }
      );
    }

    logger.error({ error, firmId: auth.firmId }, 'Failed to get import job');
    return NextResponse.json(
      { success: false, error: { code: 'FETCH_ERROR', message: 'Failed to fetch import job' } },
      { status: 500 }
    );
  }
}, { requiredPermission: 'imports.view' });

// DELETE /api/imports/[jobId] - Cancel import job
export const DELETE = withAuth(async (request, { params, auth }) => {
  try {
    const { jobId } = params as { jobId: string };

    const job = await getImportJob(jobId, auth.firmId);

    // Check cancel permission
    const canCancel = canCancelImportJob(
      { userId: auth.userId, firmId: auth.firmId, role: auth.firmRole },
      { jobId, firmId: job.firmId, uploadedById: job.uploadedById }
    );

    if (!canCancel) {
      return NextResponse.json(
        { success: false, error: { code: 'FORBIDDEN', message: 'You cannot cancel this import job' } },
        { status: 403 }
      );
    }

    await cancelImportJob(jobId, auth.firmId);

    logger.info({ jobId, userId: auth.userId }, 'Import job cancelled');

    return NextResponse.json({
      success: true,
      message: 'Import job cancelled',
    });

  } catch (error) {
    if (error instanceof ImportJobNotFoundError) {
      return NextResponse.json(
        { success: false, error: { code: 'NOT_FOUND', message: error.message } },
        { status: 404 }
      );
    }

    if (error instanceof ImportJobInvalidStateError) {
      return NextResponse.json(
        { success: false, error: { code: 'INVALID_STATE', message: error.message } },
        { status: 400 }
      );
    }

    logger.error({ error, firmId: auth.firmId }, 'Failed to cancel import job');
    return NextResponse.json(
      { success: false, error: { code: 'CANCEL_ERROR', message: 'Failed to cancel import job' } },
      { status: 500 }
    );
  }
}, { requiredPermission: 'imports.cancel' });
