// ===========================================
// Imports API - Main Routes
// ===========================================
// GET /api/imports - List import jobs
// POST /api/imports - Upload new import file
// ===========================================

import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import {
  handleFileUpload,
  listImportJobs,
  canPerformImportAction,
  ImportTypeEnum,
  IMPORT_LIMITS,
  type ImportType,
} from '@/domain/import';
import { logger } from '@/infrastructure/logging/logger';

// GET /api/imports - List import jobs for the firm
export const GET = withAuth(async (request, { auth }) => {
  try {
    const { searchParams } = new URL(request.url);
    const importType = searchParams.get('type') as ImportType | null;
    const status = searchParams.get('status') as string | null;
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '20');

    const { jobs, total } = await listImportJobs(auth.firmId, {
      importType: importType || undefined,
      status: status as any || undefined,
      limit,
      offset: (page - 1) * limit,
    });

    return NextResponse.json({
      success: true,
      data: jobs,
      meta: {
        page,
        limit,
        total,
        hasMore: (page - 1) * limit + jobs.length < total,
      },
    });
  } catch (error) {
    logger.error({ error, firmId: auth.firmId }, 'Failed to list import jobs');
    return NextResponse.json(
      { success: false, error: { code: 'FETCH_ERROR', message: 'Failed to fetch import jobs' } },
      { status: 500 }
    );
  }
}, { requiredPermission: 'imports.view' });

// POST /api/imports - Upload new import file
export const POST = withAuth(async (request, { auth }) => {
  try {
    // Parse multipart form data
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const importType = formData.get('importType') as ImportType | null;

    // Validate file
    if (!file) {
      return NextResponse.json(
        { success: false, error: { code: 'NO_FILE', message: 'No file provided' } },
        { status: 400 }
      );
    }

    // Validate import type
    if (!importType || !Object.keys(ImportTypeEnum).includes(importType)) {
      return NextResponse.json(
        { success: false, error: { code: 'INVALID_TYPE', message: 'Invalid import type' } },
        { status: 400 }
      );
    }

    // Check permissions
    const canUpload = canPerformImportAction(
      { userId: auth.userId, firmId: auth.firmId, role: auth.firmRole },
      importType,
      'upload'
    );

    if (!canUpload) {
      return NextResponse.json(
        { success: false, error: { code: 'FORBIDDEN', message: 'You do not have permission to upload this import type' } },
        { status: 403 }
      );
    }

    // Validate file extension
    const fileName = file.name.toLowerCase();
    const validExtension = IMPORT_LIMITS.allowedExtensions.some(ext => fileName.endsWith(ext));
    if (!validExtension) {
      return NextResponse.json(
        { 
          success: false, 
          error: { 
            code: 'INVALID_FILE_TYPE', 
            message: `Invalid file type. Allowed: ${IMPORT_LIMITS.allowedExtensions.join(', ')}` 
          } 
        },
        { status: 400 }
      );
    }

    // Validate file size
    if (file.size > IMPORT_LIMITS.maxFileSizeMb * 1024 * 1024) {
      return NextResponse.json(
        { 
          success: false, 
          error: { 
            code: 'FILE_TOO_LARGE', 
            message: `File size exceeds ${IMPORT_LIMITS.maxFileSizeMb}MB limit` 
          } 
        },
        { status: 400 }
      );
    }

    // Convert to buffer
    const buffer = Buffer.from(await file.arrayBuffer());

    // Process upload
    const result = await handleFileUpload(
      buffer,
      file.name,
      importType,
      auth.firmId,
      auth.userId
    );

    logger.info(
      { jobId: result.jobId, importType, fileName: file.name, firmId: auth.firmId },
      'Import file uploaded'
    );

    return NextResponse.json({
      success: true,
      data: result,
    });

  } catch (error) {
    logger.error({ error, firmId: auth.firmId }, 'Failed to upload import file');
    
    const message = error instanceof Error ? error.message : 'Failed to upload file';
    return NextResponse.json(
      { success: false, error: { code: 'UPLOAD_ERROR', message } },
      { status: 500 }
    );
  }
}, { requiredPermission: 'imports.upload' });
