// ===========================================
// Reconciliation Service
// ===========================================
// Orchestration layer for GST reconciliation
// Coordinates between repository, parsers, and matching engine
// ===========================================

import {
  ReconciliationRun,
  ReconciliationRunStatus,
  ReconciliationError,
  ReconciliationErrorCodes,
  ReconciliationSummary,
  InvoiceSource,
  NormalizedInvoice,
} from './reconciliation.types';
import { matchInvoices, MatchingEngineOutput } from './matching.engine';
import { ReconciliationRepository } from '@/infrastructure/db/reconciliation.repository';
import { parseXLSXBuffer, FileType } from '@/infrastructure/parsing/xlsx.parser';
import { parseCSVContent } from '@/infrastructure/parsing/csv.parser';
import { logger } from '@/infrastructure/logging/logger';

// ===========================================
// SERVICE CLASS
// ===========================================

class ReconciliationService {
  private repository: ReconciliationRepository;

  constructor() {
    this.repository = new ReconciliationRepository();
  }

  // ===========================================
  // RUN MANAGEMENT
  // ===========================================

  /**
   * Create a new reconciliation run
   */
  async createRun(params: {
    firmId: string;
    clientId: string;
    period: string;
    createdBy: string;
    tolerancePercent?: number;
  }): Promise<ReconciliationRun> {
    const { firmId, clientId, period, createdBy, tolerancePercent } = params;

    logger.info({
      module: 'reconciliation-service',
      action: 'CREATE_RUN',
      firmId,
      clientId,
      period,
    }, 'Creating reconciliation run');

    const run = await this.repository.createRun({
      firmId,
      clientId,
      period,
      createdBy,
      tolerancePercent,
    });

    return run;
  }

  /**
   * Get a reconciliation run by ID
   */
  async getRunById(runId: string, firmId: string): Promise<ReconciliationRun | null> {
    return this.repository.getRunById(runId, firmId);
  }

  /**
   * List reconciliation runs with filtering and pagination
   */
  async listRuns(params: {
    firmId: string;
    clientId?: string;
    status?: ReconciliationRunStatus;
    page?: number;
    limit?: number;
  }): Promise<{ runs: ReconciliationRun[]; total: number }> {
    return this.repository.listRuns(params);
  }

  // ===========================================
  // FILE UPLOAD
  // ===========================================

  /**
   * Upload and parse books (purchase register) file
   */
  async uploadBooks(params: {
    runId: string;
    firmId: string;
    userId: string;
    fileBuffer: Buffer;
    fileName: string;
    fileType: FileType;
  }): Promise<{ invoiceCount: number }> {
    const { runId, firmId, userId, fileBuffer, fileName, fileType } = params;
    const correlationId = `books_${runId}_${Date.now()}`;

    logger.info({
      module: 'reconciliation-service',
      action: 'UPLOAD_BOOKS_START',
      runId,
      fileName,
      fileType,
      correlationId,
    }, 'Starting books upload');

    // Verify run exists and is in correct state
    const run = await this.repository.getRunById(runId, firmId);
    if (!run) {
      throw new ReconciliationError(
        'Reconciliation run not found',
        ReconciliationErrorCodes.RUN_NOT_FOUND
      );
    }

    if (run.status !== ReconciliationRunStatus.CREATED && 
        run.status !== ReconciliationRunStatus.GSTR2B_UPLOADED) {
      throw new ReconciliationError(
        'Books can only be uploaded when run is in CREATED or GSTR2B_UPLOADED state',
        ReconciliationErrorCodes.INVALID_STATUS
      );
    }

    // Parse file
    let invoices: NormalizedInvoice[];
    if (fileType === 'csv') {
      const content = fileBuffer.toString('utf-8');
      invoices = parseCSVContent(content, correlationId);
    } else {
      invoices = parseXLSXBuffer(fileBuffer, correlationId);
    }

    if (invoices.length === 0) {
      throw new ReconciliationError(
        'No valid invoices found in file',
        ReconciliationErrorCodes.FILE_PARSE_ERROR
      );
    }

    // Store invoices
    await this.repository.storeInvoices(runId, invoices, InvoiceSource.BOOKS);

    // Update run status
    const newStatus = run.status === ReconciliationRunStatus.GSTR2B_UPLOADED
      ? ReconciliationRunStatus.READY
      : ReconciliationRunStatus.BOOKS_UPLOADED;

    await this.repository.updateRunStatus(runId, newStatus, {
      booksFileUrl: `/uploads/${runId}/${fileName}`, // Placeholder - actual upload to storage not implemented
      booksFileName: fileName,
      totalBooksInvoices: invoices.length,
    });

    logger.info({
      module: 'reconciliation-service',
      action: 'UPLOAD_BOOKS_COMPLETE',
      runId,
      invoiceCount: invoices.length,
      correlationId,
    }, 'Books upload completed');

    return { invoiceCount: invoices.length };
  }

  /**
   * Upload and parse GSTR-2B file
   */
  async uploadGstr2b(params: {
    runId: string;
    firmId: string;
    userId: string;
    fileBuffer: Buffer;
    fileName: string;
    fileType: FileType;
  }): Promise<{ invoiceCount: number }> {
    const { runId, firmId, userId, fileBuffer, fileName, fileType } = params;
    const correlationId = `gstr2b_${runId}_${Date.now()}`;

    logger.info({
      module: 'reconciliation-service',
      action: 'UPLOAD_GSTR2B_START',
      runId,
      fileName,
      fileType,
      correlationId,
    }, 'Starting GSTR-2B upload');

    // Verify run exists and is in correct state
    const run = await this.repository.getRunById(runId, firmId);
    if (!run) {
      throw new ReconciliationError(
        'Reconciliation run not found',
        ReconciliationErrorCodes.RUN_NOT_FOUND
      );
    }

    if (run.status !== ReconciliationRunStatus.CREATED && 
        run.status !== ReconciliationRunStatus.BOOKS_UPLOADED) {
      throw new ReconciliationError(
        'GSTR-2B can only be uploaded when run is in CREATED or BOOKS_UPLOADED state',
        ReconciliationErrorCodes.INVALID_STATUS
      );
    }

    // Parse file
    let invoices: NormalizedInvoice[];
    if (fileType === 'csv') {
      const content = fileBuffer.toString('utf-8');
      invoices = parseCSVContent(content, correlationId);
    } else {
      invoices = parseXLSXBuffer(fileBuffer, correlationId);
    }

    if (invoices.length === 0) {
      throw new ReconciliationError(
        'No valid invoices found in file',
        ReconciliationErrorCodes.FILE_PARSE_ERROR
      );
    }

    // Store invoices
    await this.repository.storeInvoices(runId, invoices, InvoiceSource.GSTR_2B);

    // Update run status
    const newStatus = run.status === ReconciliationRunStatus.BOOKS_UPLOADED
      ? ReconciliationRunStatus.READY
      : ReconciliationRunStatus.GSTR2B_UPLOADED;

    await this.repository.updateRunStatus(runId, newStatus, {
      gstr2bFileUrl: `/uploads/${runId}/${fileName}`, // Placeholder
      gstr2bFileName: fileName,
      totalGstr2bInvoices: invoices.length,
    });

    logger.info({
      module: 'reconciliation-service',
      action: 'UPLOAD_GSTR2B_COMPLETE',
      runId,
      invoiceCount: invoices.length,
      correlationId,
    }, 'GSTR-2B upload completed');

    return { invoiceCount: invoices.length };
  }

  // ===========================================
  // RECONCILIATION EXECUTION
  // ===========================================

  /**
   * Execute reconciliation matching
   */
  async executeReconciliation(params: {
    runId: string;
    firmId: string;
    userId: string;
  }): Promise<ReconciliationSummary> {
    const { runId, firmId, userId } = params;
    const correlationId = `exec_${runId}_${Date.now()}`;

    logger.info({
      module: 'reconciliation-service',
      action: 'EXECUTE_START',
      runId,
      userId,
      correlationId,
    }, 'Starting reconciliation execution');

    // Verify run exists and is ready
    const run = await this.repository.getRunById(runId, firmId);
    if (!run) {
      throw new ReconciliationError(
        'Reconciliation run not found',
        ReconciliationErrorCodes.RUN_NOT_FOUND
      );
    }

    if (run.status !== ReconciliationRunStatus.READY) {
      throw new ReconciliationError(
        'Run is not ready for execution. Ensure both files are uploaded.',
        ReconciliationErrorCodes.INVALID_STATUS
      );
    }

    // Update status to processing
    await this.repository.updateRunStatus(runId, ReconciliationRunStatus.PROCESSING);

    try {
      // Get invoices
      const booksInvoices = await this.repository.getInvoicesBySource(runId, InvoiceSource.BOOKS);
      const gstr2bInvoices = await this.repository.getInvoicesBySource(runId, InvoiceSource.GSTR_2B);

      // Execute matching
      const matchingResult: MatchingEngineOutput = matchInvoices({
        booksInvoices,
        gstr2bInvoices,
        toleranceConfig: {
          percentTolerance: Number(run.tolerancePercent),
          absoluteTolerance: 1,
          minAmountForPercentage: 100,
        },
      });

      // Store results
      await this.repository.storeResults(runId, matchingResult.results);

      // Calculate ITC totals
      const booksItcAmount = booksInvoices.reduce((sum, inv) => sum + inv.totalTax, 0);
      const gstr2bItcAmount = gstr2bInvoices.reduce((sum, inv) => sum + inv.totalTax, 0);

      // Update run with summary
      await this.repository.updateRunSummary(runId, {
        matchedCount: matchingResult.summary.matched,
        missingIn2bCount: matchingResult.summary.missingIn2b,
        missingInBooksCount: matchingResult.summary.missingInBooks,
        amountMismatchCount: matchingResult.summary.amountMismatch,
        booksItcAmount,
        gstr2bItcAmount,
        itcDifference: booksItcAmount - gstr2bItcAmount,
      });

      // Update status to completed
      await this.repository.updateRunStatus(runId, ReconciliationRunStatus.COMPLETED);

      logger.info({
        module: 'reconciliation-service',
        action: 'EXECUTE_COMPLETE',
        runId,
        matchedCount: matchingResult.summary.matched,
        missingIn2bCount: matchingResult.summary.missingIn2b,
        missingInBooksCount: matchingResult.summary.missingInBooks,
        amountMismatchCount: matchingResult.summary.amountMismatch,
        correlationId,
      }, 'Reconciliation execution completed');

      return {
        runId,
        clientId: run.clientId,
        period: run.period,
        status: ReconciliationRunStatus.COMPLETED,
        totalBooksInvoices: booksInvoices.length,
        totalGstr2bInvoices: gstr2bInvoices.length,
        matchedCount: matchingResult.summary.matched,
        missingIn2bCount: matchingResult.summary.missingIn2b,
        missingInBooksCount: matchingResult.summary.missingInBooks,
        amountMismatchCount: matchingResult.summary.amountMismatch,
        booksItcAmount,
        gstr2bItcAmount,
        itcDifference: booksItcAmount - gstr2bItcAmount,
        executedAt: new Date(),
      };
    } catch (error) {
      // Update status to failed
      await this.repository.updateRunStatus(runId, ReconciliationRunStatus.FAILED);
      
      logger.error({
        module: 'reconciliation-service',
        action: 'EXECUTE_ERROR',
        runId,
        error: error instanceof Error ? error.message : 'Unknown error',
        correlationId,
      }, 'Reconciliation execution failed');

      throw new ReconciliationError(
        'Reconciliation execution failed',
        ReconciliationErrorCodes.EXECUTION_FAILED
      );
    }
  }

  // ===========================================
  // RESULTS RETRIEVAL
  // ===========================================

  /**
   * Get reconciliation results with pagination
   */
  async getResults(params: {
    runId: string;
    firmId: string;
    bucket?: string;
    page?: number;
    limit?: number;
  }) {
    const { runId, firmId, bucket, page, limit } = params;

    // Verify run exists
    const run = await this.repository.getRunById(runId, firmId);
    if (!run) {
      throw new ReconciliationError(
        'Reconciliation run not found',
        ReconciliationErrorCodes.RUN_NOT_FOUND
      );
    }

    return this.repository.getResults({
      runId,
      bucket: bucket as any,
      page,
      limit,
    });
  }

  /**
   * Get run summary
   */
  async getRunSummary(runId: string, firmId: string): Promise<ReconciliationSummary | null> {
    const run = await this.repository.getRunById(runId, firmId);
    if (!run) {
      return null;
    }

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

  // ===========================================
  // DELETE RUN
  // ===========================================

  /**
   * Delete a reconciliation run
   * Only runs in CREATED, FAILED, or COMPLETED state can be deleted
   */
  async deleteRun(runId: string, firmId: string): Promise<void> {
    logger.info({
      module: 'reconciliation-service',
      action: 'DELETE_RUN',
      runId,
      firmId,
    }, 'Deleting reconciliation run');

    // Verify run exists
    const run = await this.repository.getRunById(runId, firmId);
    if (!run) {
      throw new ReconciliationError(
        'Reconciliation run not found',
        ReconciliationErrorCodes.RUN_NOT_FOUND
      );
    }

    // Check if run can be deleted (not while processing)
    if (run.status === ReconciliationRunStatus.PROCESSING) {
      throw new ReconciliationError(
        'Cannot delete a reconciliation run that is currently processing',
        ReconciliationErrorCodes.INVALID_STATUS
      );
    }

    // Delete the run and associated data
    await this.repository.deleteRun(runId);

    logger.info({
      module: 'reconciliation-service',
      action: 'DELETE_RUN_COMPLETE',
      runId,
    }, 'Reconciliation run deleted');
  }
}

// Export singleton instance
export const reconciliationService = new ReconciliationService();
