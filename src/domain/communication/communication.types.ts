// ===========================================
// Communication Domain - Types
// ===========================================

// Local type definitions (mirrors Prisma enums)
// These will be updated when Prisma client is regenerated
export type CommunicationChannel = 'EMAIL' | 'SMS' | 'WHATSAPP' | 'IN_APP';
export type MessageType = 'REMINDER' | 'ESCALATION' | 'CONFIRMATION' | 'WELCOME' | 'CUSTOM';
export type CommunicationStatus = 'PENDING' | 'SENT' | 'DELIVERED' | 'FAILED' | 'BOUNCED';

// Re-use Prisma types where available
import type {
  ComplianceTask,
  Client,
} from '@prisma/client';

// ===========================================
// Reminder Types
// ===========================================

export interface ReminderEligibility {
  eligible: boolean;
  reason?: string;
  taskId: string;
  clientId: string;
  daysUntilDue: number;
  reminderCount: number;
  lastReminderAt: Date | null;
}

export interface ReminderDecision {
  shouldSend: boolean;
  messageType: MessageType;
  reason: string;
}

export interface ReminderContext {
  task: ComplianceTask;
  client: Client;
  reminderCount: number;
  lastReminderAt: Date | null;
  escalationSentAt: Date | null;
  settings: CommunicationSettingsData;
}

// ===========================================
// Communication Settings
// ===========================================

export interface CommunicationSettingsData {
  remindersEnabled: boolean;
  maxRemindersPerTask: number;
  reminderIntervalDays: number;
  firstReminderDaysBefore: number;
  escalationEnabled: boolean;
  escalationAfterDays: number;
  quietHoursStart: number;
  quietHoursEnd: number;
  senderName: string;
  replyToEmail: string | null;
}

export const DEFAULT_COMMUNICATION_SETTINGS: CommunicationSettingsData = {
  remindersEnabled: true,
  maxRemindersPerTask: 3,
  reminderIntervalDays: 3,
  firstReminderDaysBefore: 5,
  escalationEnabled: true,
  escalationAfterDays: 1,
  quietHoursStart: 20, // 8 PM
  quietHoursEnd: 8,    // 8 AM
  senderName: 'CAFlow',
  replyToEmail: null,
};

// ===========================================
// Message Types
// ===========================================

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}

export interface MessageContent {
  subject: string;
  body: string;
  textBody: string;
}

export interface SendResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

// ===========================================
// Communication Log Types
// ===========================================

export interface CommunicationLogData {
  firmId: string;
  clientId: string;
  complianceTaskId?: string;
  channel: CommunicationChannel;
  messageType: MessageType;
  recipient: string;
  subject: string;
  body: string;
  sentAt: Date;
  status: CommunicationStatus;
  errorMessage?: string;
  externalMessageId?: string;
  correlationId: string;
  triggeredById?: string;
}

export interface CommunicationLogFilters {
  firmId: string;
  clientId?: string;
  complianceTaskId?: string;
  channel?: CommunicationChannel;
  messageType?: MessageType;
  status?: CommunicationStatus;
  startDate?: Date;
  endDate?: Date;
}

// ===========================================
// API Response Types
// ===========================================

export interface TriggerReminderRequest {
  complianceTaskId: string;
}

export interface TriggerReminderResponse {
  success: boolean;
  messageId?: string;
  error?: string;
}

export interface CommunicationListResponse {
  logs: CommunicationLogData[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CommunicationStatsResponse {
  totalSent: number;
  totalFailed: number;
  remindersSent: number;
  escalationsSent: number;
  byStatus: Record<CommunicationStatus, number>;
}

// ===========================================
// Escalation Types
// ===========================================

export interface EscalationTarget {
  email: string;
  name: string;
  role: 'OWNER' | 'ASSIGNED_STAFF';
}

export interface EscalationContext {
  task: ComplianceTask;
  client: Client;
  daysOverdue: number;
  reminderCount: number;
}
