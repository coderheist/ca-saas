// ===========================================
// Dashboard Module - Barrel Export
// ===========================================

// Types
export * from './dashboard.types';

// Service
export { DashboardService, getDashboardService } from './dashboard.service';

// Risk Engine
export { RiskEngine } from './risk.engine';

// Priority Rules
export {
  RISK_SCORES,
  URGENCY_THRESHOLDS,
  canAccessDashboard,
  canViewStaffLoad,
  canViewAllFirmData,
  getUrgencyFromScore,
  calculateDueDateScore,
} from './priority.rules';
