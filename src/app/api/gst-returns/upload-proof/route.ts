// ===========================================
// API Route: Upload Proof Document
// ===========================================
// POST /api/gst-returns/upload-proof
// Uploads proof document for GST return (immutable)
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import {
  uploadProof,
  UploadProofSchema,
  GSTReturnError,
} from '@/domain/gst-return';
import { enforceCanUploadProof } from '@/domain/gst-return/gst-return.policy';
import { requireAuthenticatedSession, getCorrelationId } from '@/infrastructure/auth/session';
import { isGSTReturnTrackingEnabled } from '@/infrastructure/feature-flags/gst-return.flag';
import { uploadProofFile, validateProofFile } from '@/infrastructure/storage/proof-storage';
import { logger } from '@/infrastructure/logging/logger';

export async function POST(request: NextRequest) {
  const correlationId = getCorrelationId();
  const log = logger.child({
    module: 'gst-return',
    action: 'API_UPLOAD_PROOF',
    correlationId,
  });

  try {
    // Check feature flag
    if (!isGSTReturnTrackingEnabled()) {
      log.warn('GST return tracking disabled');
      return NextResponse.json(
        { error: 'Service temporarily unavailable' },
        { status: 503 }
      );
    }

    // Require authenticated session with firm
    const session = await requireAuthenticatedSession();
    log.info({ userId: session.userId, firmId: session.firmId }, 'Upload proof request');

    // Enforce permission
    enforceCanUploadProof(session.role);

    // Parse multipart form data
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const returnId = formData.get('returnId') as string | null;
    const proofType = formData.get('proofType') as string | null;
    const notes = formData.get('notes') as string | null;

    // Validate form fields
    const validation = UploadProofSchema.safeParse({
      returnId,
      proofType,
      notes,
    });

    if (!validation.success) {
      log.warn({ errors: validation.error.errors }, 'Validation failed');
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.errors },
        { status: 400 }
      );
    }

    // Validate file
    if (!file) {
      return NextResponse.json(
        { error: 'File is required' },
        { status: 400 }
      );
    }

    const fileValidation = validateProofFile({
      size: file.size,
      type: file.type,
      name: file.name,
    });

    if (!fileValidation.valid) {
      log.warn({ error: fileValidation.error }, 'File validation failed');
      return NextResponse.json(
        { error: fileValidation.error },
        { status: 400 }
      );
    }

    // Convert file to buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Upload to storage
    const uploadResult = await uploadProofFile(
      session.firmId,
      validation.data.returnId,
      {
        name: file.name,
        buffer,
        type: file.type,
        size: file.size,
      },
      correlationId
    );

    // Create proof record
    const proof = await uploadProof(
      session.firmId,
      session.userId,
      validation.data.returnId,
      uploadResult,
      validation.data.proofType,
      validation.data.notes || undefined,
      correlationId
    );

    log.info({ proofId: proof.id }, 'Proof uploaded');

    return NextResponse.json({ proof }, { status: 201 });
  } catch (error) {
    if (error instanceof GSTReturnError) {
      log.warn({ error: error.message, code: error.code }, 'GST return error');
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }

    if (error instanceof Error && error.message === 'Authentication required') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (error instanceof Error && error.message === 'Firm association required') {
      return NextResponse.json(
        { error: 'You must be associated with a firm' },
        { status: 403 }
      );
    }

    log.error({ error }, 'Unexpected error uploading proof');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
