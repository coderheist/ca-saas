// ===========================================
// Communication Domain - Public API
// ===========================================

// Types
export * from './communication.types';

// Policy
export {
  isTaskEligibleForReminder,
  determineReminderAction,
  isInQuietHours,
  getNextReminderTime,
  checkDailyLimit,
  checkClientThrottle,
} from './reminder.policy';

// Message Builder
export {
  buildReminderMessage,
  buildEscalationMessage,
  buildConfirmationMessage,
} from './message.builder';

// Engine
export { ReminderEngine, createReminderEngine } from './reminder.engine';
