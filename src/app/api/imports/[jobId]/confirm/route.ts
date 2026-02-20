// ===========================================
// Import Confirm API Route
// ===========================================
// POST /api/imports/[jobId]/confirm - Confirm and process import
// ===========================================

import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import {
  confirmAndProcess,
  getImportJob,
  canPerformImportAction,
  ImportJobNotFoundError,
  ImportJobInvalidStateError,
  type ImportType,
} from '@/domain/import';
import { logger } from '@/infrastructure/logging/logger';

// POST /api/imports/[jobId]/confirm - Confirm and process import
export const POST = withAuth(async (request, { params, auth }) => {
  try {
    const { jobId } = params as { jobId: string };

    // Get job to check import type for permissions
    const job = await getImportJob(jobId, auth.firmId);

    // Check confirm permission (requires higher role)
    const canConfirm = canPerformImportAction(
      { userId: auth.userId, firmId: auth.firmId, role: auth.firmRole },
      job.importType as ImportType,
      'confirm'
    );

    if (!canConfirm) {
      return NextResponse.json(
        { 
          success: false, 
          error: { 
            code: 'FORBIDDEN', 
            message: 'You do not have permission to confirm this import. Contact your firm admin.' 
          } 
        },
        { status: 403 }
      );
    }

    // Process the import
    const result = await confirmAndProcess(jobId, auth.firmId, auth.userId);

    logger.info(
      { 
        jobId, 
        status: result.status, 
        successCount: result.successCount, 
        failureCount: result.failureCount,
        userId: auth.userId,
      },
      'Import processing completed'
    );

    return NextResponse.json({
      success: true,
      data: result,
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

    logger.error({ error }, 'Failed to process import');
    return NextResponse.json(
      { 
        success: false, 
        error: { 
          code: 'PROCESSING_ERROR', 
          message: error instanceof Error ? error.message : 'Failed to process import' 
        } 
      },
      { status: 500 }
    );
  }
}, { requiredPermission: 'imports.confirm' });
