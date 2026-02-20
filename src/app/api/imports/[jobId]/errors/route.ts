// ===========================================
// Import Errors Download API Route
// ===========================================
// GET /api/imports/[jobId]/errors - Download error report as Excel
// ===========================================

import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import {
  downloadErrorReport,
  getImportJob,
  canPerformImportAction,
  ImportJobNotFoundError,
  type ImportType,
} from '@/domain/import';
import { logger } from '@/infrastructure/logging/logger';

// GET /api/imports/[jobId]/errors - Download error report
export const GET = withAuth(async (request, { params, auth }) => {
  try {
    const { jobId } = params as { jobId: string };

    // Get job to check permissions
    const job = await getImportJob(jobId, auth.firmId);

    // Check download permission
    const canDownload = canPerformImportAction(
      { userId: auth.userId, firmId: auth.firmId, role: auth.firmRole },
      job.importType as ImportType,
      'downloadErrors'
    );

    if (!canDownload) {
      return NextResponse.json(
        { success: false, error: { code: 'FORBIDDEN', message: 'Access denied' } },
        { status: 403 }
      );
    }

    // Generate error report
    const buffer = await downloadErrorReport(jobId, auth.firmId);

    // Return as downloadable file
    const fileName = `import-errors-${jobId.slice(0, 8)}.xlsx`;

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Content-Length': buffer.length.toString(),
      },
    });

  } catch (error) {
    if (error instanceof ImportJobNotFoundError) {
      return NextResponse.json(
        { success: false, error: { code: 'NOT_FOUND', message: error.message } },
        { status: 404 }
      );
    }

    logger.error({ error }, 'Failed to download error report');
    return NextResponse.json(
      { success: false, error: { code: 'DOWNLOAD_ERROR', message: 'Failed to generate error report' } },
      { status: 500 }
    );
  }
}, { requiredPermission: 'imports.view' });
