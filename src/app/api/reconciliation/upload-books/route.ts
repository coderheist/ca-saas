// ===========================================
// Reconciliation API - Upload Books
// ===========================================
// POST /api/reconciliation/upload-books
// Uploads purchase register (books) file
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { reconciliationService } from '@/domain/reconciliation/reconciliation.service';
import { ReconciliationError } from '@/domain/reconciliation/reconciliation.types';
import { FileType } from '@/infrastructure/parsing/xlsx.parser';
import { logger } from '@/infrastructure/logging/logger';

// Max file size: 10MB
const MAX_FILE_SIZE = 10 * 1024 * 1024;

export async function POST(request: NextRequest) {
  try {
    // Authenticate
    const session = await getServerSession(authOptions);
    if (!session?.user?.firmId) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Parse multipart form data
    const formData = await request.formData();
    const runId = formData.get('runId') as string;
    const file = formData.get('file') as File | null;

    // Validate inputs
    if (!runId) {
      return NextResponse.json(
        { error: 'Run ID is required' },
        { status: 400 }
      );
    }

    if (!file) {
      return NextResponse.json(
        { error: 'File is required' },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: 'File size exceeds 10MB limit' },
        { status: 400 }
      );
    }

    // Determine file type
    const fileName = file.name.toLowerCase();
    let fileType: FileType;
    
    if (fileName.endsWith('.csv')) {
      fileType = 'csv';
    } else if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
      fileType = 'xlsx';
    } else {
      return NextResponse.json(
        { error: 'Invalid file type. Only CSV and Excel files are supported.' },
        { status: 400 }
      );
    }

    // Convert file to buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Upload and parse
    const result = await reconciliationService.uploadBooks({
      runId,
      firmId: session.user.firmId,
      userId: session.user.id,
      fileBuffer: buffer,
      fileName: file.name,
      fileType,
    });

    logger.info({
      module: 'reconciliation-api',
      action: 'UPLOAD_BOOKS',
      runId,
      firmId: session.user.firmId,
      fileName: file.name,
      invoiceCount: result.invoiceCount,
    }, 'Books file uploaded');

    return NextResponse.json({
      success: true,
      data: {
        fileName: file.name,
        invoiceCount: result.invoiceCount,
        message: `Successfully parsed ${result.invoiceCount} invoices from purchase register`,
      },
    });

  } catch (error) {
    if (error instanceof ReconciliationError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: 400 }
      );
    }

    logger.error({
      module: 'reconciliation-api',
      action: 'UPLOAD_BOOKS_ERROR',
      error: error instanceof Error ? error.message : 'Unknown error',
    }, 'Failed to upload books file');

    return NextResponse.json(
      { error: 'Failed to process file. Please check the file format.' },
      { status: 500 }
    );
  }
}
