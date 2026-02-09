// ===========================================
// Billing Domain - Types
// ===========================================

// Local enum definitions to avoid Prisma dependency until models are generated
export type SubscriptionPlan = 'FREE' | 'STARTER' | 'PROFESSIONAL' | 'ENTERPRISE';
export type SubscriptionStatus = 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | 'EXPIRED';
export type BillingCycle = 'MONTHLY' | 'YEARLY';

// ===========================================
// Plan Definitions
// ===========================================

export interface PlanLimits {
  clientsLimit: number;
  aiCreditsLimit: number;
  storageLimitMb: number;
  membersLimit: number;
  reconRunsLimit: number;
}

export interface PlanFeatures {
  aiNoticeAnalysis: boolean;
  gstReconciliation: boolean;
  clientPortal: boolean;
  customBranding: boolean;
  prioritySupport: boolean;
  apiAccess: boolean;
  advancedReports: boolean;
  auditLogs: boolean;
}

export interface PlanPricing {
  monthly: number;
  yearly: number;
}

export interface PlanDefinition {
  plan: SubscriptionPlan;
  name: string;
  displayName: string;
  description: string;
  monthlyPrice: number;
  yearlyPrice: number;
  pricing: PlanPricing;
  limits: PlanLimits;
  features: PlanFeatures;
  sortOrder: number;
}

// ===========================================
// Subscription Types
// ===========================================

export interface SubscriptionData {
  id: string;
  firmId: string;
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  billingCycle: BillingCycle;
  pricePerMonth: number;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  trialEndsAt?: Date | null;
  cancelledAt?: Date | null;
  aiCreditsUsed: number;
  aiCreditsResetAt?: Date | null;
  // Optional legacy fields for compatibility
  clientsUsed?: number;
  clientsLimit?: number;
  aiCreditsLimit?: number;
  storageUsedMb?: number;
  storageLimitMb?: number;
}

export interface CreateSubscriptionInput {
  firmId: string;
  plan: SubscriptionPlan;
  billingCycle?: 'MONTHLY' | 'YEARLY';
}

export interface ChangeSubscriptionInput {
  firmId: string;
  newPlan: SubscriptionPlan;
}

export interface CancelSubscriptionInput {
  firmId: string;
  reason?: string;
}

export interface SubscriptionUsage {
  clients: { used: number; limit: number; percentage: number };
  aiCredits: { used: number; limit: number; percentage: number };
  storage: { used: number; limit: number; percentage: number };
  members: { used: number; limit: number; percentage: number };
}

// ===========================================
// Feature Gate Types
// ===========================================

export type FeatureGateResult = 
  | { allowed: true }
  | { allowed: false; reason: string; upgradeRequired: boolean; suggestedPlan?: SubscriptionPlan };

export type GateType = 'HARD_BLOCK' | 'SOFT_BLOCK' | 'READ_ONLY' | 'ALLOWED';

export interface FeatureCheckResult {
  gateType: GateType;
  allowed: boolean;
  reason?: string;
  currentUsage?: number;
  limit?: number;
  upgradeUrl?: string;
}

// ===========================================
// Usage Tracking Types
// ===========================================

export type UsageType = 
  | 'CLIENT_CREATE'
  | 'AI_CALL'
  | 'AI_ANALYSIS'
  | 'RECON_RUN'
  | 'RECONCILIATION_RUN'
  | 'STORAGE_UPLOAD'
  | 'EMAIL_SENT';

export interface UsageIncrement {
  firmId: string;
  usageType: UsageType;
  amount: number;
  resourceId?: string;
}

// ===========================================
// Payment Types
// ===========================================

export interface RazorpaySubscription {
  id: string;
  plan_id: string;
  customer_id: string;
  status: string;
  current_start: number;
  current_end: number;
}

export interface RazorpayPayment {
  id: string;
  amount: number;
  currency: string;
  status: string;
  order_id?: string;
}

export interface WebhookPayload {
  event: string;
  payload: {
    subscription?: { entity: RazorpaySubscription };
    payment?: { entity: RazorpayPayment };
  };
}

// ===========================================
// API Types
// ===========================================

export interface CurrentPlanResponse {
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  displayName: string;
  currentPeriodEnd: Date;
  usage: SubscriptionUsage;
  features: PlanFeatures;
  trialEndsAt?: Date;
  cancelAtPeriodEnd: boolean;
}

export interface UpgradeRequest {
  targetPlan: SubscriptionPlan;
  billingCycle: 'monthly' | 'yearly';
}

export interface UpgradeResponse {
  success: boolean;
  checkoutUrl?: string;
  error?: string;
}

// ===========================================
// Payment Result Types
// ===========================================

export interface PaymentResult {
  success: boolean;
  subscriptionId?: string;
  error?: string;
}

// ===========================================
// Usage Report Types
// ===========================================

export interface UsageMetricItem {
  used: number;
  limit: number;
  percentage: number;
}

export interface UsageSummary {
  firmId: string;
  period: {
    start: Date;
    end: Date;
  };
  usage: {
    clients: UsageMetricItem;
    members: UsageMetricItem;
    aiCredits: UsageMetricItem;
    reconciliations: UsageMetricItem;
  };
}

export interface UsageReport {
  firmId: string;
  period: {
    start: Date;
    end: Date;
  };
  totalEvents: number;
  byType: Record<string, number>;
  byDay: Record<string, number>;
  recentActivity: {
    type: string;
    value: number;
    timestamp: Date;
    metadata: Record<string, any> | null;
  }[];
}

