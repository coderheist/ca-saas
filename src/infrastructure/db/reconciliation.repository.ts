// ===========================================
// Reconciliation Repository
// ===========================================
// Data access layer for reconciliation entities
// Handles all database operations with proper error handling
// ===========================================

import { prisma } from '@/lib/prisma';
import {
  ReconciliationRun,
  ReconciliationInvoice,
  ReconciliationResultWithInvoices,
  ReconciliationSummary,
  ReconciliationRunStatus,
  InvoiceSource,
  ReconciliationBucket,
  NormalizedInvoice,
  MatchResult,
  ReconciliationError,
  ReconciliationErrorCodes,
} from '@/domain/reconciliation/reconciliation.types';
import { logger } from '@/infrastructure/logging/logger';
import { Prisma } from '@prisma/client';

// ===========================================
// TYPE CONVERTERS
// ===========================================

function toReconciliationRun(dbRun: any): ReconciliationRun {
  return {
    id: dbRun.id,
    firmId: dbRun.firmId,
    clientId: dbRun.clientId,
    period: dbRun.period,
    status: dbRun.status as ReconciliationRunStatus,
    booksFileUrl: dbRun.booksFileUrl,
    booksFileName: dbRun.booksFileName,
    gstr2bFileUrl: dbRun.gstr2bFileUrl,
    gstr2bFileName: dbRun.gstr2bFileName,
    totalBooksInvoices: dbRun.totalBooksInvoices,
    totalGstr2bInvoices: dbRun.totalGstr2bInvoices,
    matchedCount: dbRun.matchedCount,
    missingIn2bCount: dbRun.missingIn2bCount,
    missingInBooksCount: dbRun.missingInBooksCount,
    amountMismatchCount: dbRun.amountMismatchCount,
    booksItcAmount: dbRun.booksItcAmount ? Number(dbRun.booksItcAmount) : null,
    gstr2bItcAmount: dbRun.gstr2bItcAmount ? Number(dbRun.gstr2bItcAmount) : null,
    itcDifference: dbRun.itcDifference ? Number(dbRun.itcDifference) : null,
    tolerancePercent: Number(dbRun.tolerancePercent),
    createdBy: dbRun.createdBy,
    executedBy: dbRun.executedBy,
    executedAt: dbRun.executedAt,
    createdAt: dbRun.createdAt,
    updatedAt: dbRun.updatedAt,
    client: dbRun.client ? {
      id: dbRun.client.id,
      businessName: dbRun.client.businessName,
      gstin: dbRun.client.gstin,
    } : undefined,
  };
}

function toReconciliationInvoice(dbInvoice: any): ReconciliationInvoice {
  return {
    id: dbInvoice.id,
    runId: dbInvoice.runId,
    source: dbInvoice.source as InvoiceSource,
    gstin: dbInvoice.gstin,
    vendorName: dbInvoice.vendorName,
    invoiceNumber: dbInvoice.invoiceNumber,
    invoiceDate: dbInvoice.invoiceDate,
    taxableValue: Number(dbInvoice.taxableValue),
    igst: Number(dbInvoice.igst),
    cgst: Number(dbInvoice.cgst),
    sgst: Number(dbInvoice.sgst),
    totalTax: Number(dbInvoice.totalTax),
    rowNumber: dbInvoice.rowNumber,
    rawData: dbInvoice.rawData as Record<string, unknown> | null,
    createdAt: dbInvoice.createdAt,
  };
}

// ===========================================
// REPOSITORY CLASS
// ===========================================

export class ReconciliationRepository {
  // ===========================================
  // RUN OPERATIONS
  // ===========================================

  /**
   * Create a new reconciliation run
   */
  async createRun(data: {
    firmId: string;
    clientId: string;
    period: string;
    createdBy: string;
    tolerancePercent?: number;
  }): Promise<ReconciliationRun> {
    try {
      const run = await prisma.gSTReconciliationRun.create({
        data: {
          firmId: data.firmId,
          clientId: data.clientId,
          period: data.period,
          createdBy: data.createdBy,
          tolerancePercent: data.tolerancePercent ?? 1,
          status: 'CREATED',
        },
        include: {
          client: {
            select: {
              id: true,
              businessName: true,
              gstin: true,
            },
          },
        },
      });

      logger.info({
        module: 'reconciliation',
        action: 'RUN_CREATED',
        runId: run.id,
        firmId: data.firmId,
        clientId: data.clientId,
        period: data.period,
      }, 'Reconciliation run created');

      return toReconciliationRun(run);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          throw new ReconciliationError(
            'A reconciliation run already exists for this client and period',
            ReconciliationErrorCodes.DUPLICATE_RUN
          );
        }
      }
      throw error;
    }
  }

  /**
   * Get run by ID with firm isolation
   */
  async getRunById(runId: string, firmId: string): Promise<ReconciliationRun | null> {
    const run = await prisma.gSTReconciliationRun.findFirst({
      where: {
        id: runId,
        firmId: firmId,
      },
      include: {
        client: {
          select: {
            id: true,
            businessName: true,
            gstin: true,
          },
        },
      },
    });

    return run ? toReconciliationRun(run) : null;
  }

  /**
   * List runs for a firm with pagination
   */
  async listRuns(params: {
    firmId: string;
    clientId?: string;
    status?: ReconciliationRunStatus;
    page?: number;
    limit?: number;
  }): Promise<{ runs: ReconciliationRun[]; total: number }> {
    const { firmId, clientId, status, page = 1, limit = 20 } = params;
    const skip = (page - 1) * limit;

    const where: Prisma.GSTReconciliationRunWhereInput = {
      firmId,
      ...(clientId && { clientId }),
      ...(status && { status }),
    };

    const [runs, total] = await Promise.all([
      prisma.gSTReconciliationRun.findMany({
        where,
        include: {
          client: {
            select: {
              id: true,
              businessName: true,
              gstin: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.gSTReconciliationRun.count({ where }),
    ]);

    return {
      runs: runs.map(toReconciliationRun),
      total,
    };
  }

  /**
   * Update run status
   */
  async updateRunStatus(
    runId: string,
    status: ReconciliationRunStatus,
    additionalData?: Partial<{
      booksFileUrl: string;
      booksFileName: string;
      gstr2bFileUrl: string;
      gstr2bFileName: string;
      totalBooksInvoices: number;
      totalGstr2bInvoices: number;
      executedBy: string;
      executedAt: Date;
    }>
  ): Promise<void> {
    await prisma.gSTReconciliationRun.update({
      where: { id: runId },
      data: {
        status,
        ...additionalData,
      },
    });

    logger.info({
      module: 'reconciliation',
      action: 'RUN_STATUS_UPDATED',
      runId,
      status,
    }, 'Reconciliation run status updated');
  }

  /**
   * Update run summary after execution
   */
  async updateRunSummary(
    runId: string,
    summary: {
      matchedCount: number;
      missingIn2bCount: number;
      missingInBooksCount: number;
      amountMismatchCount: number;
      booksItcAmount: number;
      gstr2bItcAmount: number;
      itcDifference: number;
    }
  ): Promise<void> {
    await prisma.gSTReconciliationRun.update({
      where: { id: runId },
      data: {
        status: 'COMPLETED',
        matchedCount: summary.matchedCount,
        missingIn2bCount: summary.missingIn2bCount,
        missingInBooksCount: summary.missingInBooksCount,
        amountMismatchCount: summary.amountMismatchCount,
        booksItcAmount: summary.booksItcAmount,
        gstr2bItcAmount: summary.gstr2bItcAmount,
        itcDifference: summary.itcDifference,
        executedAt: new Date(),
      },
    });
  }

  // ===========================================
  // INVOICE OPERATIONS
  // ===========================================

  /**
   * Store parsed invoices
   */
  async storeInvoices(
    runId: string,
    invoices: NormalizedInvoice[],
    source: InvoiceSource
  ): Promise<string[]> {
    const invoiceIds: string[] = [];

    // Batch insert for performance
    const batchSize = 100;
    for (let i = 0; i < invoices.length; i += batchSize) {
      const batch = invoices.slice(i, i + batchSize);
      
      const created = await prisma.reconciliationInvoice.createMany({
        data: batch.map(inv => ({
          runId,
          source,
          gstin: inv.gstin,
          vendorName: inv.vendorName,
          invoiceNumber: inv.invoiceNumber,
          invoiceDate: inv.invoiceDate,
          taxableValue: inv.taxableValue,
          igst: inv.igst,
          cgst: inv.cgst,
          sgst: inv.sgst,
          totalTax: inv.totalTax,
          rowNumber: inv.rowNumber,
          rawData: inv.rawData as Prisma.JsonObject,
        })),
      });

      // Get IDs of created invoices
      const createdInvoices = await prisma.reconciliationInvoice.findMany({
        where: {
          runId,
          source,
        },
        select: { id: true },
        orderBy: { createdAt: 'asc' },
        skip: i,
        take: batch.length,
      });

      invoiceIds.push(...createdInvoices.map(inv => inv.id));
    }

    logger.info({
      module: 'reconciliation',
      action: 'INVOICES_STORED',
      runId,
      source,
      count: invoices.length,
    }, 'Invoices stored');

    return invoiceIds;
  }

  /**
   * Get invoices for a run by source
   */
  async getInvoicesBySource(
    runId: string,
    source: InvoiceSource
  ): Promise<ReconciliationInvoice[]> {
    const invoices = await prisma.reconciliationInvoice.findMany({
      where: {
        runId,
        source,
      },
      orderBy: { rowNumber: 'asc' },
    });

    return invoices.map(toReconciliationInvoice);
  }

  /**
   * Delete all invoices for a run (for re-upload)
   */
  async deleteInvoicesBySource(runId: string, source: InvoiceSource): Promise<void> {
    await prisma.reconciliationInvoice.deleteMany({
      where: {
        runId,
        source,
      },
    });
  }

  // ===========================================
  // RESULT OPERATIONS
  // ===========================================

  /**
   * Store match results
   */
  async storeResults(runId: string, results: MatchResult[]): Promise<void> {
    // Delete existing results (if re-running)
    await prisma.reconciliationResult.deleteMany({
      where: { runId },
    });

    // Create invoice ID mapping
    const invoiceIdMap = new Map<string, string>();
    
    // Batch insert results
    const batchSize = 100;
    for (let i = 0; i < results.length; i += batchSize) {
      const batch = results.slice(i, i + batchSize);
      
      await prisma.reconciliationResult.createMany({
        data: batch.map(result => ({
          runId,
          bucket: result.bucket,
          booksInvoiceId: result.booksInvoice?.id || null,
          gstr2bInvoiceId: result.gstr2bInvoice?.id || null,
          taxableDiff: result.taxableDiff,
          taxDiff: result.taxDiff,
          diffPercent: result.diffPercent,
          matchKey: result.matchKey,
        })),
      });
    }

    logger.info({
      module: 'reconciliation',
      action: 'RESULTS_STORED',
      runId,
      count: results.length,
    }, 'Reconciliation results stored');
  }

  /**
   * Get results with pagination and optional bucket filter
   */
  async getResults(params: {
    runId: string;
    bucket?: ReconciliationBucket;
    page?: number;
    limit?: number;
  }): Promise<{ results: ReconciliationResultWithInvoices[]; total: number }> {
    const { runId, bucket, page = 1, limit = 50 } = params;
    const skip = (page - 1) * limit;

    const where: Prisma.ReconciliationResultWhereInput = {
      runId,
      ...(bucket && { bucket }),
    };

    const [results, total] = await Promise.all([
      prisma.reconciliationResult.findMany({
        where,
        include: {
          booksInvoice: true,
          gstr2bInvoice: true,
        },
        orderBy: [
          { bucket: 'asc' },
          { createdAt: 'asc' },
        ],
        skip,
        take: limit,
      }),
      prisma.reconciliationResult.count({ where }),
    ]);

    return {
      results: results.map(r => ({
        id: r.id,
        runId: r.runId,
        bucket: r.bucket as ReconciliationBucket,
        booksInvoice: r.booksInvoice ? toReconciliationInvoice(r.booksInvoice) : null,
        gstr2bInvoice: r.gstr2bInvoice ? toReconciliationInvoice(r.gstr2bInvoice) : null,
        taxableDiff: r.taxableDiff ? Number(r.taxableDiff) : null,
        taxDiff: r.taxDiff ? Number(r.taxDiff) : null,
        diffPercent: r.diffPercent ? Number(r.diffPercent) : null,
        matchKey: r.matchKey,
        notes: r.notes,
      })),
      total,
    };
  }

  /**
   * Get summary for a run
   */
  async getRunSummary(runId: string, firmId: string): Promise<ReconciliationSummary | null> {
    const run = await this.getRunById(runId, firmId);
    if (!run) return null;

    return {
      runId: run.id,
      clientId: run.clientId,
      period: run.period,
      status: run.status,
      totalBooksInvoices: run.totalBooksInvoices,
      totalGstr2bInvoices: run.totalGstr2bInvoices,
      matchedCount: run.matchedCount,
      missingIn2bCount: run.missingIn2bCount,
      missingInBooksCount: run.missingInBooksCount,
      amountMismatchCount: run.amountMismatchCount,
      booksItcAmount: run.booksItcAmount,
      gstr2bItcAmount: run.gstr2bItcAmount,
      itcDifference: run.itcDifference,
      executedAt: run.executedAt,
    };
  }

  /**
   * Delete a reconciliation run and all associated data
   */
  async deleteRun(runId: string): Promise<void> {
    logger.info({
      module: 'reconciliation-repository',
      action: 'DELETE_RUN',
      runId,
    }, 'Deleting reconciliation run and associated data');

    // Use transaction to delete all related data
    await prisma.$transaction([
      // Delete results first (they reference invoices)
      prisma.reconciliationResult.deleteMany({
        where: { runId },
      }),
      // Delete invoices
      prisma.reconciliationInvoice.deleteMany({
        where: { runId },
      }),
      // Finally delete the run
      prisma.gSTReconciliationRun.delete({
        where: { id: runId },
      }),
    ]);

    logger.info({
      module: 'reconciliation-repository',
      action: 'DELETE_RUN_COMPLETE',
      runId,
    }, 'Reconciliation run deleted');
  }
}

// Export singleton instance
export const reconciliationRepository = new ReconciliationRepository();
