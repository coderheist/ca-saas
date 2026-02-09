// ===========================================
// Audit Domain - Types
// ===========================================
// Type definitions for audit logging system
// ===========================================

// ===========================================
// Action & Entity Types (mirror Prisma enums)
// ===========================================

export type AuditAction =
  // Auth & User
  | 'USER_LOGIN'
  | 'USER_LOGOUT'
  | 'USER_CREATED'
  | 'USER_UPDATED'
  | 'PASSWORD_CHANGED'
  // Firm
  | 'FIRM_CREATED'
  | 'FIRM_UPDATED'
  | 'FIRM_SETTINGS_CHANGED'
  // Members
  | 'MEMBER_INVITED'
  | 'MEMBER_REMOVED'
  | 'MEMBER_ROLE_CHANGED'
  // Clients
  | 'CLIENT_CREATED'
  | 'CLIENT_UPDATED'
  | 'CLIENT_DELETED'
  | 'CLIENT_RESTORED'
  // Compliance Tasks
  | 'TASK_CREATED'
  | 'TASK_UPDATED'
  | 'TASK_COMPLETED'
  | 'TASK_REOPENED'
  | 'TASK_ASSIGNED'
  // GST Returns
  | 'GST_RETURN_CREATED'
  | 'GST_RETURN_FILED'
  | 'GST_RETURN_UPDATED'
  // Reconciliation
  | 'RECON_STARTED'
  | 'RECON_COMPLETED'
  | 'RECON_ENTRY_RESOLVED'
  // Notices
  | 'NOTICE_UPLOADED'
  | 'NOTICE_ANALYZED'
  | 'NOTICE_RESPONSE_CREATED'
  // Documents
  | 'DOCUMENT_UPLOADED'
  | 'DOCUMENT_DELETED'
  // Communications
  | 'COMMUNICATION_SENT'
  | 'REMINDER_TRIGGERED'
  // Billing
  | 'SUBSCRIPTION_CREATED'
  | 'SUBSCRIPTION_CHANGED'
  | 'SUBSCRIPTION_CANCELLED'
  | 'PAYMENT_RECEIVED'
  | 'PAYMENT_FAILED'
  // System
  | 'SETTINGS_UPDATED'
  | 'EXPORT_REQUESTED'
  | 'API_KEY_CREATED'
  | 'API_KEY_REVOKED'
  // Security
  | 'ACCESS_DENIED'
  | 'RATE_LIMIT_HIT'
  | 'SUSPICIOUS_ACTIVITY';

export type AuditEntityType =
  | 'USER'
  | 'FIRM'
  | 'MEMBER'
  | 'CLIENT'
  | 'COMPLIANCE_TASK'
  | 'GST_RETURN'
  | 'RECONCILIATION'
  | 'NOTICE'
  | 'DOCUMENT'
  | 'COMMUNICATION'
  | 'SUBSCRIPTION'
  | 'PAYMENT'
  | 'SETTINGS'
  | 'API_KEY'
  | 'SYSTEM';

// ===========================================
// Audit Record Types
// ===========================================

/**
 * Input for creating an audit record
 */
export interface AuditInput {
  firmId: string;
  actorUserId: string;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId?: string;
  metadata?: AuditMetadata;
  correlationId: string;
  ipAddress?: string;
  userAgent?: string;
}

/**
 * Sanitized metadata - NO PII allowed
 */
export interface AuditMetadata {
  // State changes
  previousState?: Record<string, unknown>;
  newState?: Record<string, unknown>;
  
  // Context
  reason?: string;
  source?: string;
  count?: number;
  
  // Results
  success?: boolean;
  errorCode?: string;
  duration?: number;
  
  // Additional safe fields
  [key: string]: unknown;
}

/**
 * Audit record from database
 */
export interface AuditRecord {
  id: string;
  firmId: string;
  actorUserId: string;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string | null;
  metadata: AuditMetadata | null;
  correlationId: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: Date;
  
  // Joined data
  actorUser?: {
    id: string;
    name: string | null;
    email: string;
  };
}

// ===========================================
// Query Types
// ===========================================

export interface AuditListQuery {
  firmId: string;
  startDate?: Date;
  endDate?: Date;
  action?: AuditAction;
  entityType?: AuditEntityType;
  entityId?: string;
  actorUserId?: string;
  correlationId?: string;
  limit?: number;
  offset?: number;
}

export interface AuditListResult {
  logs: AuditRecord[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
  };
}

// ===========================================
// Action Descriptions (for UI)
// ===========================================

export const ACTION_DESCRIPTIONS: Record<AuditAction, string> = {
  // Auth & User
  USER_LOGIN: 'User logged in',
  USER_LOGOUT: 'User logged out',
  USER_CREATED: 'User account created',
  USER_UPDATED: 'User account updated',
  PASSWORD_CHANGED: 'Password changed',
  // Firm
  FIRM_CREATED: 'Firm created',
  FIRM_UPDATED: 'Firm details updated',
  FIRM_SETTINGS_CHANGED: 'Firm settings changed',
  // Members
  MEMBER_INVITED: 'Team member invited',
  MEMBER_REMOVED: 'Team member removed',
  MEMBER_ROLE_CHANGED: 'Member role changed',
  // Clients
  CLIENT_CREATED: 'Client added',
  CLIENT_UPDATED: 'Client updated',
  CLIENT_DELETED: 'Client deleted',
  CLIENT_RESTORED: 'Client restored',
  // Compliance Tasks
  TASK_CREATED: 'Compliance task created',
  TASK_UPDATED: 'Compliance task updated',
  TASK_COMPLETED: 'Compliance task completed',
  TASK_REOPENED: 'Compliance task reopened',
  TASK_ASSIGNED: 'Compliance task assigned',
  // GST Returns
  GST_RETURN_CREATED: 'GST return created',
  GST_RETURN_FILED: 'GST return filed',
  GST_RETURN_UPDATED: 'GST return updated',
  // Reconciliation
  RECON_STARTED: 'Reconciliation started',
  RECON_COMPLETED: 'Reconciliation completed',
  RECON_ENTRY_RESOLVED: 'Reconciliation entry resolved',
  // Notices
  NOTICE_UPLOADED: 'Notice uploaded',
  NOTICE_ANALYZED: 'Notice analyzed by AI',
  NOTICE_RESPONSE_CREATED: 'Notice response created',
  // Documents
  DOCUMENT_UPLOADED: 'Document uploaded',
  DOCUMENT_DELETED: 'Document deleted',
  // Communications
  COMMUNICATION_SENT: 'Communication sent',
  REMINDER_TRIGGERED: 'Reminder triggered',
  // Billing
  SUBSCRIPTION_CREATED: 'Subscription created',
  SUBSCRIPTION_CHANGED: 'Subscription changed',
  SUBSCRIPTION_CANCELLED: 'Subscription cancelled',
  PAYMENT_RECEIVED: 'Payment received',
  PAYMENT_FAILED: 'Payment failed',
  // System
  SETTINGS_UPDATED: 'Settings updated',
  EXPORT_REQUESTED: 'Data export requested',
  API_KEY_CREATED: 'API key created',
  API_KEY_REVOKED: 'API key revoked',
  // Security
  ACCESS_DENIED: 'Access denied',
  RATE_LIMIT_HIT: 'Rate limit reached',
  SUSPICIOUS_ACTIVITY: 'Suspicious activity detected',
};

// ===========================================
// PII Fields to Sanitize
// ===========================================

export const PII_FIELDS = [
  'password',
  'passwordHash',
  'email',
  'phone',
  'mobile',
  'address',
  'pan',
  'aadhaar',
  'aadhar',
  'bankAccount',
  'accountNumber',
  'ifsc',
  'creditCard',
  'ssn',
  'dob',
  'dateOfBirth',
  'token',
  'secret',
  'apiKey',
  'accessToken',
  'refreshToken',
];
