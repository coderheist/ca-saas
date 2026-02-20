// ===========================================
// Import Module - Public API
// ===========================================

// Types - exported separately to satisfy isolatedModules
export type {
  ClientImportRow,
  ComplianceStatusRow,
  ImportJob,
  ValidatedRow,
  InvalidRow,
  ValidationResult,
  ImportPreview,
  ImportResult,
} from './import.types';

// Type aliases need explicit re-export
export type { ImportType, ImportJobStatus, ImportErrorCodeType } from './import.types';

// Values and classes
export {
  ImportTypeEnum,
  ImportJobStatusEnum,
  ImportErrorCode,
  ClientImportRowSchema,
  ComplianceStatusRowSchema,
  CLIENT_IMPORT_COLUMNS,
  COMPLIANCE_UPDATE_COLUMNS,
  IMPORT_LIMITS,
  ImportJobNotFoundError,
  ImportJobInvalidStateError,
  ImportValidationError,
} from './import.types';

// Re-export ImportError interface (conflicts with class name in types)
export type { ImportError } from './import.types';

// Service
export {
  handleFileUpload,
  validateAndPreview,
  confirmAndProcess,
  getImportJob,
  listImportJobs,
  cancelImportJob,
  downloadErrorReport,
  type UploadResult,
} from './import.service';

// Policy
export {
  canPerformImportAction,
  canAccessImportJob,
  canCancelImportJob,
  assertCanPerformImportAction,
  getAllowedImportActions,
  canAccessImports,
  buildImportAuditMetadata,
  ImportUnauthorizedError,
  type ImportActor,
  type ImportJobContext,
  type ImportAuditEvent,
} from './import.policy';
