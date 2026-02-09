// ===========================================
// Notice Module - Public Exports
// ===========================================

// Types
export type {
  Notice,
  NoticeWithClient,
  NoticeWithAnalysis,
  NoticeAnalysis,
  NoticeSection,
  NoticeDeadline,
  ActionItem,
  NoticeType,
  Department,
  NoticeSource,
  NoticeStatus,
  RiskLevel,
  UploadNoticeInput,
  UploadNoticeResult,
  AnalyzeNoticeResult,
  ListNoticesQuery,
  ListNoticesResult,
  AIAnalysisInput,
  AIAnalysisOutput,
} from './notice.types';

export {
  NoticeTypeEnum,
  DepartmentEnum,
  NoticeSourceEnum,
  NoticeStatusEnum,
  RiskLevelEnum,
  UploadNoticeInputSchema,
  NoticeNotFoundError,
  NoticeNotInFirmError,
  UnauthorizedNoticeAccessError,
  NoticeTextExtractionError,
  AIAnalysisError,
  GuardrailViolationError,
  NOTICE_DISCLAIMER,
  MAX_NOTICE_TEXT_LENGTH,
  MIN_NOTICE_TEXT_LENGTH,
} from './notice.types';

// Service
export {
  uploadNotice,
  analyzeNotice,
  getNotice,
  listNotices,
  updateNoticeStatus,
  deleteNotice,
} from './notice.service';

// Policy
export {
  canUploadNotice,
  canViewAllNotices,
  canAnalyzeNotice,
  canUpdateNoticeStatus,
  canDeleteNotice,
  isStaffRole,
  isBusinessClient,
  enforceCanUploadNotice,
  enforceCanAnalyzeNotice,
  enforceCanAccessNotice,
  getNoticeAccessFilter,
  canAccessNotice,
} from './notice.policy';

// AI Guardrails
export {
  validateAIOutput,
  generateFallbackOutput,
  sanitizeInputText,
  validateExtractedText,
  getGuardrailVersion,
} from './ai-guardrails';

// Prompt Builder
export {
  buildAnalysisPrompt,
  parseAIResponse,
  PROMPT_VERSION,
  AIResponseSchema,
} from './ai-prompt.builder';
