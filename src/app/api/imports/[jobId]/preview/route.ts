// ===========================================
// Import Preview API Route
// ===========================================
// POST /api/imports/[jobId]/preview - Validate and preview import
// ===========================================

import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import {
  validateAndPreview,
  getImportJob,
  canPerformImportAction,
  ImportJobNotFoundError,
  ImportJobInvalidStateError,
  type ImportType,
} from '@/domain/import';
import { logger } from '@/infrastructure/logging/logger';

// POST /api/imports/[jobId]/preview - Validate and get preview
export const POST = withAuth(async (request, { params, auth }) => {
  try {
    const { jobId } = params as { jobId: string };

    // Get job to check import type for permissions
    const job = await getImportJob(jobId, auth.firmId);

    // Check preview permission
    const canPreview = canPerformImportAction(
      { userId: auth.userId, firmId: auth.firmId, role: auth.firmRole },
      job.importType as ImportType,
      'preview'
    );

    if (!canPreview) {
      return NextResponse.json(
        { success: false, error: { code: 'FORBIDDEN', message: 'You do not have permission to preview this import' } },
        { status: 403 }
      );
    }

    // Run validation
    const preview = await validateAndPreview(jobId, auth.firmId);

    logger.info(
      { jobId, validCount: preview.validCount, invalidCount: preview.invalidCount },
      'Import preview generated'
    );

    return NextResponse.json({
      success: true,
      data: preview,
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

    // Handle validation errors (missing columns, etc.)
    const message = error instanceof Error ? error.message : 'Validation failed';
    if (message.includes('Missing required column')) {
      return NextResponse.json(
        { success: false, error: { code: 'MISSING_COLUMN', message } },
        { status: 400 }
      );
    }

    logger.error({ error }, 'Failed to generate import preview');
    return NextResponse.json(
      { success: false, error: { code: 'PREVIEW_ERROR', message: 'Failed to validate import file' } },
      { status: 500 }
    );
  }
}, { requiredPermission: 'imports.preview' });
