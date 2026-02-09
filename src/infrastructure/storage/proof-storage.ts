// ===========================================
// Infrastructure - Proof Storage Service
// ===========================================
// Handles file uploads for GST return proofs
// Uses S3-compatible storage (AWS S3, Supabase Storage, etc.)
// ===========================================

import { logger } from '@/infrastructure/logging/logger';
import {
  getMaxProofFileSize,
  getAllowedProofMimeTypes,
} from '@/infrastructure/feature-flags/gst-return.flag';

// ===========================================
// Types
// ===========================================

export interface UploadResult {
  fileName: string;
  fileUrl: string;
  fileSize: number;
  mimeType: string;
}

export interface StorageConfig {
  bucket: string;
  region?: string;
  endpoint?: string;
}

// ===========================================
// File Validation
// ===========================================

/**
 * Validate file before upload
 */
export function validateProofFile(
  file: { size: number; type: string; name: string }
): { valid: boolean; error?: string } {
  const maxSize = getMaxProofFileSize();
  const allowedTypes = getAllowedProofMimeTypes();

  // Check file size
  if (file.size > maxSize) {
    return {
      valid: false,
      error: `File size exceeds maximum allowed (${Math.round(maxSize / 1024 / 1024)}MB)`,
    };
  }

  // Check MIME type
  if (!allowedTypes.includes(file.type)) {
    return {
      valid: false,
      error: `File type not allowed. Allowed types: ${allowedTypes.join(', ')}`,
    };
  }

  return { valid: true };
}

/**
 * Generate unique file key for storage
 */
export function generateFileKey(
  firmId: string,
  returnId: string,
  fileName: string
): string {
  const timestamp = Date.now();
  const sanitizedFileName = fileName.replace(/[^a-zA-Z0-9.-]/g, '_');
  return `gst-returns/${firmId}/${returnId}/${timestamp}_${sanitizedFileName}`;
}

// ===========================================
// Supabase Storage Implementation
// ===========================================

/**
 * Upload file to Supabase Storage
 * This is the default implementation for the CA SaaS
 */
export async function uploadToSupabaseStorage(
  bucket: string,
  filePath: string,
  fileBuffer: Buffer,
  contentType: string,
  correlationId: string
): Promise<{ url: string }> {
  const log = logger.child({
    module: 'storage',
    action: 'UPLOAD_TO_SUPABASE',
    correlationId,
  });

  try {
    // Import Supabase client dynamically
    const { createClient } = await import('@supabase/supabase-js');
    
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error('Supabase configuration missing');
    }

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Upload to storage
    const { data, error } = await supabase.storage
      .from(bucket)
      .upload(filePath, fileBuffer, {
        contentType,
        upsert: false, // Never overwrite existing files
      });

    if (error) {
      log.error({ error: error.message }, 'Supabase upload failed');
      throw new Error(`Upload failed: ${error.message}`);
    }

    // Get public URL
    const { data: urlData } = supabase.storage
      .from(bucket)
      .getPublicUrl(data.path);

    log.info({ path: data.path }, 'File uploaded to Supabase');

    return { url: urlData.publicUrl };
  } catch (error) {
    log.error({ error }, 'Storage upload error');
    throw error;
  }
}

// ===========================================
// Local/Mock Storage (Development)
// ===========================================

/**
 * Mock storage for development/testing
 * Stores files locally or returns mock URLs
 */
export async function uploadToLocalStorage(
  filePath: string,
  _fileBuffer: Buffer,
  correlationId: string
): Promise<{ url: string }> {
  const log = logger.child({
    module: 'storage',
    action: 'UPLOAD_LOCAL',
    correlationId,
  });

  log.warn('Using local/mock storage - not for production');

  // In development, just return a mock URL
  const mockUrl = `/uploads/${filePath}`;
  
  return { url: mockUrl };
}

// ===========================================
// Main Upload Function
// ===========================================

/**
 * Upload proof file to storage
 * Automatically selects storage provider based on environment
 */
export async function uploadProofFile(
  firmId: string,
  returnId: string,
  file: {
    name: string;
    buffer: Buffer;
    type: string;
    size: number;
  },
  correlationId: string
): Promise<UploadResult> {
  const log = logger.child({
    module: 'storage',
    action: 'UPLOAD_PROOF',
    firmId,
    returnId,
    correlationId,
  });

  // Validate file
  const validation = validateProofFile({
    size: file.size,
    type: file.type,
    name: file.name,
  });

  if (!validation.valid) {
    throw new Error(validation.error);
  }

  // Generate unique file key
  const fileKey = generateFileKey(firmId, returnId, file.name);

  log.info({ fileName: file.name, fileKey }, 'Uploading proof file');

  // Determine storage provider
  const bucket = process.env.STORAGE_BUCKET || 'gst-proofs';
  const useSupabase = !!process.env.NEXT_PUBLIC_SUPABASE_URL;

  let url: string;

  if (useSupabase) {
    const result = await uploadToSupabaseStorage(
      bucket,
      fileKey,
      file.buffer,
      file.type,
      correlationId
    );
    url = result.url;
  } else {
    // Fallback to local storage for development
    const result = await uploadToLocalStorage(fileKey, file.buffer, correlationId);
    url = result.url;
  }

  log.info({ url }, 'Proof file uploaded');

  return {
    fileName: file.name,
    fileUrl: url,
    fileSize: file.size,
    mimeType: file.type,
  };
}
