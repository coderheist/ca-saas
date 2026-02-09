// ===========================================
// Infrastructure - GST Return Feature Flags
// ===========================================
// Feature toggles for GST return functionality
// ===========================================

/**
 * Check if GST return tracking is enabled
 */
export function isGSTReturnTrackingEnabled(): boolean {
  return process.env.FEATURE_GST_RETURN_TRACKING !== 'false';
}

/**
 * Check if proof upload is required for filing
 */
export function isProofRequiredForFiling(): boolean {
  return process.env.FEATURE_PROOF_REQUIRED_FOR_FILING !== 'false';
}

/**
 * Check if file storage is enabled (S3/object storage)
 */
export function isFileStorageEnabled(): boolean {
  return !!process.env.S3_BUCKET_NAME || !!process.env.STORAGE_BUCKET;
}

/**
 * Get maximum file size for proof uploads (in bytes)
 * Default: 10MB
 */
export function getMaxProofFileSize(): number {
  const maxSize = process.env.MAX_PROOF_FILE_SIZE;
  return maxSize ? parseInt(maxSize, 10) : 10 * 1024 * 1024; // 10MB
}

/**
 * Get allowed MIME types for proof uploads
 */
export function getAllowedProofMimeTypes(): string[] {
  return [
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/jpg',
  ];
}
