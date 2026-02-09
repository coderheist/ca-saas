// ===========================================
// GST Reconciliation Feature Flag
// ===========================================
// Controls access to the GST Reconciliation module
// Primary revenue driver - enable for premium tiers
// ===========================================

import { prisma } from '@/lib/prisma';

/**
 * Global module toggle - check if reconciliation module is enabled
 */
export function isReconciliationModuleEnabled(): boolean {
  return process.env.FEATURE_RECONCILIATION !== 'false';
}

export interface ReconciliationFeatureConfig {
  enabled: boolean;
  maxRunsPerMonth: number;
  maxInvoicesPerRun: number;
  allowExport: boolean;
  allowBulkActions: boolean;
}

const DEFAULT_CONFIG: ReconciliationFeatureConfig = {
  enabled: false,
  maxRunsPerMonth: 0,
  maxInvoicesPerRun: 0,
  allowExport: false,
  allowBulkActions: false,
};

const TIER_CONFIGS: Record<string, ReconciliationFeatureConfig> = {
  free: {
    enabled: false,
    maxRunsPerMonth: 0,
    maxInvoicesPerRun: 0,
    allowExport: false,
    allowBulkActions: false,
  },
  starter: {
    enabled: true,
    maxRunsPerMonth: 5,
    maxInvoicesPerRun: 500,
    allowExport: false,
    allowBulkActions: false,
  },
  professional: {
    enabled: true,
    maxRunsPerMonth: 50,
    maxInvoicesPerRun: 5000,
    allowExport: true,
    allowBulkActions: true,
  },
  enterprise: {
    enabled: true,
    maxRunsPerMonth: -1, // Unlimited
    maxInvoicesPerRun: -1, // Unlimited
    allowExport: true,
    allowBulkActions: true,
  },
};

/**
 * Check if reconciliation feature is enabled for a firm
 */
export async function isReconciliationEnabled(firmId: string): Promise<boolean> {
  const config = await getReconciliationConfig(firmId);
  return config.enabled;
}

/**
 * Get reconciliation feature configuration for a firm
 */
export async function getReconciliationConfig(firmId: string): Promise<ReconciliationFeatureConfig> {
  try {
    const firm = await prisma.firm.findUnique({
      where: { id: firmId },
      include: { subscription: { select: { plan: true } } },
    });

    if (!firm) {
      return DEFAULT_CONFIG;
    }

    const tier = firm.subscription?.plan?.toLowerCase() || 'free';
    return TIER_CONFIGS[tier] || DEFAULT_CONFIG;
  } catch (error) {
    console.error('Failed to get reconciliation config:', error);
    return DEFAULT_CONFIG;
  }
}

/**
 * Check if a firm can create a new reconciliation run
 */
export async function canCreateReconciliationRun(firmId: string): Promise<{
  allowed: boolean;
  reason?: string;
}> {
  const config = await getReconciliationConfig(firmId);

  if (!config.enabled) {
    return {
      allowed: false,
      reason: 'GST Reconciliation is not available on your current plan. Please upgrade to access this feature.',
    };
  }

  // Check monthly limit
  if (config.maxRunsPerMonth > 0) {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const runsThisMonth = await prisma.gSTReconciliationRun.count({
      where: {
        firmId,
        createdAt: { gte: startOfMonth },
      },
    });

    if (runsThisMonth >= config.maxRunsPerMonth) {
      return {
        allowed: false,
        reason: `You have reached the monthly limit of ${config.maxRunsPerMonth} reconciliation runs. Please upgrade to create more.`,
      };
    }
  }

  return { allowed: true };
}

/**
 * Check if a firm can upload a file with given invoice count
 */
export async function canUploadInvoices(
  firmId: string,
  invoiceCount: number
): Promise<{
  allowed: boolean;
  reason?: string;
}> {
  const config = await getReconciliationConfig(firmId);

  if (!config.enabled) {
    return {
      allowed: false,
      reason: 'GST Reconciliation is not available on your current plan.',
    };
  }

  // Check invoice limit (-1 means unlimited)
  if (config.maxInvoicesPerRun > 0 && invoiceCount > config.maxInvoicesPerRun) {
    return {
      allowed: false,
      reason: `Your plan supports up to ${config.maxInvoicesPerRun} invoices per run. This file has ${invoiceCount} invoices. Please upgrade or split your file.`,
    };
  }

  return { allowed: true };
}

/**
 * Check if a firm can export reconciliation results
 */
export async function canExportResults(firmId: string): Promise<boolean> {
  const config = await getReconciliationConfig(firmId);
  return config.enabled && config.allowExport;
}

/**
 * Check if a firm can perform bulk actions on results
 */
export async function canPerformBulkActions(firmId: string): Promise<boolean> {
  const config = await getReconciliationConfig(firmId);
  return config.enabled && config.allowBulkActions;
}

/**
 * Get feature usage stats for a firm
 */
export async function getReconciliationUsage(firmId: string): Promise<{
  runsThisMonth: number;
  maxRuns: number;
  isUnlimited: boolean;
}> {
  const config = await getReconciliationConfig(firmId);
  
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const runsThisMonth = await prisma.gSTReconciliationRun.count({
    where: {
      firmId,
      createdAt: { gte: startOfMonth },
    },
  });

  return {
    runsThisMonth,
    maxRuns: config.maxRunsPerMonth,
    isUnlimited: config.maxRunsPerMonth === -1,
  };
}
