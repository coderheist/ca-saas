// ===========================================
// Feature Flags - Communication Module
// ===========================================

import { logger } from '@/infrastructure/logging/logger';

// ===========================================
// Flag Functions
// ===========================================

/**
 * Check if communication module is enabled
 */
export function isCommunicationModuleEnabled(): boolean {
  const enabled = process.env.FEATURE_COMMUNICATION_MODULE !== 'false';
  
  if (!enabled) {
    logger.warn({ module: 'communication' }, 'Communication module is disabled via feature flag');
  }
  
  return enabled;
}

/**
 * Check if automated email reminders are enabled
 */
export function isEmailRemindersEnabled(): boolean {
  return process.env.FEATURE_EMAIL_REMINDERS !== 'false';
}

/**
 * Check if SMS reminders are enabled
 */
export function isSmsRemindersEnabled(): boolean {
  return process.env.FEATURE_SMS_REMINDERS === 'true';
}

/**
 * Check if WhatsApp reminders are enabled
 */
export function isWhatsappRemindersEnabled(): boolean {
  return process.env.FEATURE_WHATSAPP_REMINDERS === 'true';
}

/**
 * Check if client portal is enabled
 */
export function isClientPortalEnabled(): boolean {
  return process.env.FEATURE_CLIENT_PORTAL === 'true';
}

/**
 * Check if escalation notifications are enabled
 */
export function isEscalationEnabled(): boolean {
  return process.env.FEATURE_ESCALATION !== 'false';
}

/**
 * Get max reminders per task
 */
export function getMaxRemindersPerTask(): number {
  const value = process.env.MAX_REMINDERS_PER_TASK;
  return value ? parseInt(value, 10) : 5;
}

// ===========================================
// Helper Functions
// ===========================================

/**
 * Check if a communication channel is enabled
 */
export function isChannelEnabled(
  channel: 'EMAIL' | 'SMS' | 'WHATSAPP'
): boolean {
  switch (channel) {
    case 'EMAIL':
      return isEmailRemindersEnabled();
    case 'SMS':
      return isSmsRemindersEnabled();
    case 'WHATSAPP':
      return isWhatsappRemindersEnabled();
    default:
      return false;
  }
}

/**
 * Get all communication feature flag statuses
 */
export interface CommunicationFeatureFlagStatus {
  communicationModule: boolean;
  emailReminders: boolean;
  smsReminders: boolean;
  whatsappReminders: boolean;
  clientPortal: boolean;
  escalation: boolean;
  maxRemindersPerTask: number;
}

export function getCommunicationFeatureFlags(): CommunicationFeatureFlagStatus {
  return {
    communicationModule: isCommunicationModuleEnabled(),
    emailReminders: isEmailRemindersEnabled(),
    smsReminders: isSmsRemindersEnabled(),
    whatsappReminders: isWhatsappRemindersEnabled(),
    clientPortal: isClientPortalEnabled(),
    escalation: isEscalationEnabled(),
    maxRemindersPerTask: getMaxRemindersPerTask(),
  };
}
