// ===========================================
// API Route - Notice Upload
// ===========================================
// POST /api/notices/upload - Upload a notice PDF
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import { uploadNotice, UploadNoticeInputSchema } from '@/domain/notice';
import { isNoticeUploadEnabled, isPDFExtractionEnabled } from '@/infrastructure/feature-flags/ai-notice.flag';
import { validatePDFBuffer, SUPPORTED_MIME_TYPES, MAX_PDF_SIZE_BYTES } from '@/infrastructure/parsing/pdf.parser';
import { v4 as uuidv4 } from 'uuid';

export const POST = withAuth(async (request, { auth }) => {
  const correlationId = uuidv4();

  try {
    // Check feature flag
    if (!isNoticeUploadEnabled()) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'FEATURE_DISABLED',
            message: 'Notice upload is temporarily disabled',
          },
        },
        { status: 503 }
      );
    }

    // Parse multipart form data
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const clientId = formData.get('clientId') as string;
    const title = formData.get('title') as string;
    const noticeType = formData.get('noticeType') as string | null;
    const department = formData.get('department') as string | null;
    const referenceNumber = formData.get('referenceNumber') as string | null;
    const assessmentYear = formData.get('assessmentYear') as string | null;
    const noticeDate = formData.get('noticeDate') as string | null;
    const dueDate = formData.get('dueDate') as string | null;
    const notes = formData.get('notes') as string | null;

    // Validate file
    if (!file) {
      return NextResponse.json(
        {
          success: false,
          error: { code: 'MISSING_FILE', message: 'PDF file is required' },
        },
        { status: 400 }
      );
    }

    // Check file type
    if (!SUPPORTED_MIME_TYPES.includes(file.type)) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'INVALID_FILE_TYPE',
            message: 'Only PDF files are supported',
          },
        },
        { status: 400 }
      );
    }

    // Check file size
    if (file.size > MAX_PDF_SIZE_BYTES) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'FILE_TOO_LARGE',
            message: 'File size exceeds 10MB limit',
          },
        },
        { status: 400 }
      );
    }

    // Validate input
    const inputValidation = UploadNoticeInputSchema.safeParse({
      clientId,
      title,
      noticeType: noticeType || undefined,
      department: department || undefined,
      referenceNumber: referenceNumber || undefined,
      assessmentYear: assessmentYear || undefined,
      noticeDate: noticeDate || undefined,
      dueDate: dueDate || undefined,
      notes: notes || undefined,
    });

    if (!inputValidation.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: inputValidation.error.errors[0].message,
            details: inputValidation.error.errors,
          },
        },
        { status: 400 }
      );
    }

    // Convert file to buffer
    const buffer = Buffer.from(await file.arrayBuffer());

    // Validate PDF buffer
    const pdfValidation = validatePDFBuffer(buffer);
    if (!pdfValidation.valid) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'INVALID_PDF',
            message: pdfValidation.reason || 'Invalid PDF file',
          },
        },
        { status: 400 }
      );
    }

    // Upload notice
    const result = await uploadNotice(
      auth.firmId,
      auth.userId,
      auth.firmRole as any,
      buffer,
      file.name,
      inputValidation.data,
      correlationId
    );

    return NextResponse.json({
      success: true,
      data: result,
      meta: {
        correlationId,
        canAnalyze: isPDFExtractionEnabled() && result.textExtracted,
      },
    });
  } catch (error) {
    console.error('Error uploading notice:', error);

    // Handle specific errors
    if (error instanceof Error) {
      if (error.name === 'NoticeNotInFirmError') {
        return NextResponse.json(
          {
            success: false,
            error: { code: 'CLIENT_NOT_FOUND', message: 'Client not found in firm' },
          },
          { status: 404 }
        );
      }
      if (error.name === 'UnauthorizedNoticeAccessError') {
        return NextResponse.json(
          {
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'You do not have permission to upload notices' },
          },
          { status: 403 }
        );
      }
    }

    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'UPLOAD_ERROR',
          message: error instanceof Error ? error.message : 'Failed to upload notice',
        },
        meta: { correlationId },
      },
      { status: 500 }
    );
  }
}, { requiredPermission: 'notices.manage' });
