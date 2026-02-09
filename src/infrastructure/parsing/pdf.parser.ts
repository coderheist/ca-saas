// ===========================================
// PDF Parser - Text Extraction
// ===========================================
// Extract text content from PDF documents
// ===========================================

import { logger } from '@/infrastructure/logging/logger';

// ===========================================
// PDF Text Extraction
// ===========================================

/**
 * Extract text content from a PDF buffer
 * Uses pdf-parse library for extraction
 */
export async function extractTextFromPDF(
  buffer: Buffer,
  correlationId: string
): Promise<string> {
  const log = logger.child({
    module: 'parsing',
    action: 'PDF_EXTRACT',
    correlationId,
  });

  log.info({ bufferSize: buffer.length }, 'Starting PDF text extraction');

  try {
    // Dynamic import to avoid issues in edge runtime
    const pdfParse = (await import('pdf-parse')).default;
    
    const data = await pdfParse(buffer, {
      // Limit pages to prevent memory issues
      max: 50,
    });

    const text = data.text?.trim() || '';
    
    log.info(
      {
        pageCount: data.numpages,
        charCount: text.length,
        wordCount: text.split(/\s+/).length,
      },
      'PDF text extraction completed'
    );

    if (!text || text.length === 0) {
      log.warn('No text content extracted from PDF');
      throw new PDFExtractionError('PDF appears to be empty or image-based');
    }

    // Clean up extracted text
    const cleanedText = cleanExtractedText(text);
    
    return cleanedText;
  } catch (error) {
    log.error({ error }, 'PDF extraction failed');

    if (error instanceof PDFExtractionError) {
      throw error;
    }

    // Handle specific pdf-parse errors
    if (error instanceof Error) {
      if (error.message.includes('password')) {
        throw new PDFExtractionError('PDF is password protected');
      }
      if (error.message.includes('Invalid PDF')) {
        throw new PDFExtractionError('Invalid or corrupted PDF file');
      }
    }

    throw new PDFExtractionError(
      error instanceof Error ? error.message : 'Failed to extract text from PDF'
    );
  }
}

/**
 * Clean up extracted PDF text
 * - Remove excessive whitespace
 * - Normalize line breaks
 * - Remove common artifacts
 */
function cleanExtractedText(text: string): string {
  return text
    // Normalize line endings
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    // Remove excessive blank lines
    .replace(/\n{3,}/g, '\n\n')
    // Remove excessive spaces
    .replace(/[ \t]+/g, ' ')
    // Remove page headers/footers artifacts (common patterns)
    .replace(/Page \d+ of \d+/gi, '')
    .replace(/^\d+\s*$/gm, '') // Standalone page numbers
    // Trim each line
    .split('\n')
    .map(line => line.trim())
    .join('\n')
    // Final trim
    .trim();
}

/**
 * Validate PDF buffer before processing
 */
export function validatePDFBuffer(buffer: Buffer): { valid: boolean; reason?: string } {
  // Check minimum size
  if (buffer.length < 100) {
    return { valid: false, reason: 'File is too small to be a valid PDF' };
  }

  // Check PDF magic bytes
  const header = buffer.slice(0, 5).toString('ascii');
  if (!header.startsWith('%PDF-')) {
    return { valid: false, reason: 'File does not appear to be a valid PDF' };
  }

  // Check maximum size (10MB)
  const maxSize = 10 * 1024 * 1024;
  if (buffer.length > maxSize) {
    return { valid: false, reason: 'PDF file is too large (max 10MB)' };
  }

  return { valid: true };
}

/**
 * Get PDF metadata without full extraction
 */
export async function getPDFMetadata(buffer: Buffer): Promise<PDFMetadata> {
  try {
    const pdfParse = (await import('pdf-parse')).default;
    
    const data = await pdfParse(buffer, {
      max: 1, // Only parse first page for metadata
    });

    return {
      pageCount: data.numpages,
      title: data.info?.Title || null,
      author: data.info?.Author || null,
      creationDate: data.info?.CreationDate || null,
      producer: data.info?.Producer || null,
    };
  } catch (error) {
    return {
      pageCount: 0,
      title: null,
      author: null,
      creationDate: null,
      producer: null,
    };
  }
}

// ===========================================
// Types
// ===========================================

export interface PDFMetadata {
  pageCount: number;
  title: string | null;
  author: string | null;
  creationDate: string | null;
  producer: string | null;
}

export class PDFExtractionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PDFExtractionError';
  }
}

// ===========================================
// Constants
// ===========================================

export const SUPPORTED_MIME_TYPES = [
  'application/pdf',
];

export const MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_PAGE_COUNT = 50;
