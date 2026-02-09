// ===========================================
// Notice Module - Notice Service
// ===========================================
// Core notice business logic
// ===========================================

import { prisma } from '@/lib/prisma';
import { logger } from '@/infrastructure/logging/logger';
import { isAINoticeEnabled } from '@/infrastructure/feature-flags/ai-notice.flag';
import { extractTextFromPDF } from '@/infrastructure/parsing/pdf.parser';
import { callLLM } from '@/infrastructure/ai/llm.client';
import {
  Notice,
  NoticeWithClient,
  NoticeWithAnalysis,
  NoticeAnalysis,
  UploadNoticeInput,
  UploadNoticeResult,
  AnalyzeNoticeResult,
  ListNoticesQuery,
  ListNoticesResult,
  NoticeNotFoundError,
  NoticeNotInFirmError,
  NoticeTextExtractionError,
  AIAnalysisError,
  NOTICE_DISCLAIMER,
  RiskLevel,
} from './notice.types';
import {
  enforceCanUploadNotice,
  enforceCanAnalyzeNotice,
  enforceCanAccessNotice,
  getNoticeAccessFilter,
} from './notice.policy';
import { buildAnalysisPrompt, parseAIResponse, PROMPT_VERSION } from './ai-prompt.builder';
import {
  validateAIOutput,
  generateFallbackOutput,
  validateExtractedText,
  getGuardrailVersion,
} from './ai-guardrails';
import type { FirmRole } from '@/domain/identity/identity.types';

// ===========================================
// Upload Notice
// ===========================================

export async function uploadNotice(
  firmId: string,
  userId: string,
  role: FirmRole,
  fileBuffer: Buffer,
  fileName: string,
  input: UploadNoticeInput,
  correlationId: string
): Promise<UploadNoticeResult> {
  const log = logger.child({
    module: 'notice',
    action: 'UPLOAD_NOTICE',
    firmId,
    correlationId,
  });

  // Enforce permission
  enforceCanUploadNotice(role);

  log.info({ clientId: input.clientId, fileName }, 'Uploading notice');

  // Verify client belongs to firm
  const client = await prisma.client.findFirst({
    where: {
      id: input.clientId,
      firmId,
      deletedAt: null,
    },
  });

  if (!client) {
    log.warn({ clientId: input.clientId }, 'Client not found');
    throw new NoticeNotInFirmError();
  }

  // Extract text from PDF
  let extractedText: string | null = null;
  let textExtracted = false;

  try {
    extractedText = await extractTextFromPDF(fileBuffer, correlationId);
    const validation = validateExtractedText(extractedText || '');
    textExtracted = validation.valid;
    if (!validation.valid) {
      log.warn({ reason: validation.reason }, 'Text extraction produced invalid content');
      extractedText = null;
    }
  } catch (error) {
    log.error({ error }, 'Failed to extract text from PDF');
    // Don't fail upload - just mark text as not extracted
    extractedText = null;
    textExtracted = false;
  }

  // TODO: Upload file to S3/storage
  // For now, generate placeholder URL
  const fileUrl = `uploads/${firmId}/notices/${Date.now()}_${fileName}`;

  // Create notice record
  const notice = await prisma.notice.create({
    data: {
      firmId,
      clientId: input.clientId,
      title: input.title,
      noticeType: input.noticeType || 'OTHER',
      department: input.department || 'OTHER',
      source: 'MANUAL_UPLOAD',
      referenceNumber: input.referenceNumber || null,
      assessmentYear: input.assessmentYear || null,
      noticeDate: input.noticeDate ? new Date(input.noticeDate) : null,
      receivedDate: new Date(),
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      originalFileUrl: fileUrl,
      originalFileName: fileName,
      extractedText,
      uploadedById: userId,
      status: 'RECEIVED',
      notes: input.notes || null,
    },
  });

  log.info({ noticeId: notice.id, textExtracted }, 'Notice uploaded successfully');

  // Log activity
  await prisma.activityLog.create({
    data: {
      firmId,
      userId,
      action: 'notice.uploaded',
      entityType: 'Notice',
      entityId: notice.id,
      newValues: {
        clientName: client.businessName,
        fileName,
        textExtracted,
      },
    },
  });

  return {
    noticeId: notice.id,
    fileName,
    textExtracted,
    charCount: extractedText?.length || 0,
  };
}

// ===========================================
// Analyze Notice
// ===========================================

export async function analyzeNotice(
  firmId: string,
  userId: string,
  role: FirmRole,
  noticeId: string,
  correlationId: string
): Promise<AnalyzeNoticeResult> {
  const log = logger.child({
    module: 'notice',
    action: 'ANALYZE_NOTICE',
    firmId,
    noticeId,
    correlationId,
  });

  // Check feature flag
  if (!isAINoticeEnabled()) {
    throw new AIAnalysisError('AI notice analysis is currently disabled');
  }

  // Enforce permission
  enforceCanAnalyzeNotice(role);

  // Fetch notice with client
  const notice = await prisma.notice.findFirst({
    where: {
      id: noticeId,
      firmId,
      deletedAt: null,
    },
    include: {
      client: true,
    },
  });

  if (!notice) {
    throw new NoticeNotFoundError(noticeId);
  }

  if (!notice.extractedText) {
    throw new NoticeTextExtractionError('No text content available for analysis');
  }

  log.info({ clientId: notice.clientId }, 'Starting AI analysis');

  const startTime = Date.now();

  // Build safe prompt
  const prompt = buildAnalysisPrompt({
    noticeId: notice.id,
    extractedText: notice.extractedText,
    noticeType: notice.noticeType as any,
    department: notice.department as any,
  });

  let analysisResult: AnalyzeNoticeResult;
  let rawResponse = '';
  let tokensUsed = 0;
  let passedGuardrails = true;
  let guardrailNotes: string | null = null;

  try {
    // Call LLM
    const llmResponse = await callLLM(
      prompt.systemPrompt,
      prompt.userPrompt,
      correlationId
    );

    rawResponse = llmResponse.content;
    tokensUsed = llmResponse.tokensUsed;

    // Parse response
    const parsed = parseAIResponse(rawResponse);

    // Validate against guardrails
    const guardrailResult = validateAIOutput(
      {
        summary: parsed.summary,
        sections: parsed.sections,
        deadlines: parsed.deadlines,
        actionChecklist: parsed.actionChecklist,
        keyPoints: parsed.keyPoints,
        riskLevel: parsed.riskLevel as RiskLevel,
        rawResponse,
      },
      correlationId
    );

    passedGuardrails = guardrailResult.passed;
    if (!passedGuardrails) {
      guardrailNotes = guardrailResult.violations.join('; ');
      log.warn({ violations: guardrailResult.violations }, 'Guardrail violations detected');
      
      // Use sanitized output or fallback
      const safeOutput = guardrailResult.sanitizedOutput || generateFallbackOutput(notice.noticeType);
      analysisResult = {
        analysisId: '', // Will be set after DB save
        summary: safeOutput.summary,
        sections: safeOutput.sections,
        deadlines: safeOutput.deadlines,
        actionChecklist: safeOutput.actionChecklist,
        keyPoints: safeOutput.keyPoints,
        riskLevel: safeOutput.riskLevel,
        tokensUsed,
        processingTime: Date.now() - startTime,
        disclaimer: NOTICE_DISCLAIMER,
      };
    } else {
      analysisResult = {
        analysisId: '', // Will be set after DB save
        summary: parsed.summary,
        sections: parsed.sections,
        deadlines: parsed.deadlines,
        actionChecklist: parsed.actionChecklist,
        keyPoints: parsed.keyPoints,
        riskLevel: parsed.riskLevel as RiskLevel,
        tokensUsed,
        processingTime: Date.now() - startTime,
        disclaimer: NOTICE_DISCLAIMER,
      };
    }
  } catch (error) {
    log.error({ error }, 'AI analysis failed');
    
    // Use fallback
    const fallback = generateFallbackOutput(notice.noticeType);
    passedGuardrails = false;
    guardrailNotes = `Analysis error: ${error instanceof Error ? error.message : 'Unknown error'}`;
    
    analysisResult = {
      analysisId: '',
      summary: fallback.summary,
      sections: fallback.sections,
      deadlines: fallback.deadlines,
      actionChecklist: fallback.actionChecklist,
      keyPoints: fallback.keyPoints,
      riskLevel: fallback.riskLevel,
      tokensUsed: 0,
      processingTime: Date.now() - startTime,
      disclaimer: NOTICE_DISCLAIMER,
    };
  }

  // Save analysis to database
  const analysis = await prisma.noticeAnalysis.create({
    data: {
      noticeId: notice.id,
      summary: analysisResult.summary,
      sections: analysisResult.sections as any,
      deadlines: analysisResult.deadlines as any,
      actionChecklist: analysisResult.actionChecklist as any,
      keyPoints: analysisResult.keyPoints as any,
      riskLevel: analysisResult.riskLevel,
      aiModel: 'gpt-4o', // From LLM client
      promptVersion: PROMPT_VERSION,
      tokensUsed,
      processingTime: analysisResult.processingTime,
      passedGuardrails,
      guardrailNotes,
      createdById: userId,
    },
  });

  analysisResult.analysisId = analysis.id;

  // Log AI usage
  await prisma.aILog.create({
    data: {
      firmId,
      userId,
      feature: 'NOTICE_SUMMARIZER',
      model: 'gpt-4o',
      promptTemplate: PROMPT_VERSION,
      inputTokens: Math.floor(tokensUsed * 0.6), // Estimate
      outputTokens: Math.floor(tokensUsed * 0.4),
      responseTime: analysisResult.processingTime,
      success: passedGuardrails,
      errorMessage: guardrailNotes,
    },
  });

  // Update notice status
  await prisma.notice.update({
    where: { id: notice.id },
    data: { status: 'UNDER_REVIEW' },
  });

  log.info(
    { analysisId: analysis.id, tokensUsed, passedGuardrails },
    'Analysis completed'
  );

  // Log activity
  await prisma.activityLog.create({
    data: {
      firmId,
      userId,
      action: 'notice.analyzed',
      entityType: 'Notice',
      entityId: notice.id,
      newValues: {
        analysisId: analysis.id,
        riskLevel: analysisResult.riskLevel,
        passedGuardrails,
      },
    },
  });

  return analysisResult;
}

// ===========================================
// Get Notice Detail
// ===========================================

export async function getNotice(
  firmId: string,
  role: FirmRole,
  noticeId: string,
  assignedClientIds: string[] = [],
  ownClientId?: string,
  correlationId?: string
): Promise<NoticeWithAnalysis> {
  const notice = await prisma.notice.findFirst({
    where: {
      id: noticeId,
      firmId,
      deletedAt: null,
    },
    include: {
      client: {
        select: {
          id: true,
          businessName: true,
          gstin: true,
        },
      },
      analyses: {
        orderBy: { createdAt: 'desc' },
        take: 5, // Keep last 5 analyses
      },
    },
  });

  if (!notice) {
    throw new NoticeNotFoundError(noticeId);
  }

  // Enforce access
  enforceCanAccessNotice(role, notice.clientId, assignedClientIds, ownClientId);

  // Cast through unknown as Prisma JsonValue types are compatible at runtime
  return notice as unknown as NoticeWithAnalysis;
}

// ===========================================
// List Notices
// ===========================================

export async function listNotices(
  firmId: string,
  role: FirmRole,
  query: ListNoticesQuery,
  assignedClientIds: string[] = [],
  ownClientId?: string,
  correlationId?: string
): Promise<ListNoticesResult> {
  const { clientId, status, department, search, page = 1, limit = 20 } = query;
  const skip = (page - 1) * limit;

  // Build where clause with access filter
  const accessFilter = getNoticeAccessFilter(role, assignedClientIds, ownClientId);
  
  const whereClause: any = {
    firmId,
    deletedAt: null,
  };

  // Apply access filter
  if (accessFilter.type === 'ASSIGNED_ONLY') {
    whereClause.clientId = { in: accessFilter.assignedClientIds };
  } else if (accessFilter.type === 'OWN_ONLY') {
    whereClause.clientId = accessFilter.ownClientId;
  }

  // Apply query filters
  if (clientId) {
    whereClause.clientId = clientId;
  }
  if (status) {
    whereClause.status = status;
  }
  if (department) {
    whereClause.department = department;
  }
  if (search) {
    whereClause.OR = [
      { title: { contains: search, mode: 'insensitive' } },
      { referenceNumber: { contains: search, mode: 'insensitive' } },
      { client: { businessName: { contains: search, mode: 'insensitive' } } },
    ];
  }

  const [notices, total] = await Promise.all([
    prisma.notice.findMany({
      where: whereClause,
      include: {
        client: {
          select: {
            id: true,
            businessName: true,
            gstin: true,
            pan: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.notice.count({ where: whereClause }),
  ]);

  return {
    notices: notices as NoticeWithClient[],
    total,
    page,
    limit,
    hasMore: skip + notices.length < total,
  };
}

// ===========================================
// Update Notice Status
// ===========================================

export async function updateNoticeStatus(
  firmId: string,
  userId: string,
  role: FirmRole,
  noticeId: string,
  status: string,
  correlationId: string
): Promise<Notice> {
  const log = logger.child({
    module: 'notice',
    action: 'UPDATE_NOTICE_STATUS',
    firmId,
    noticeId,
    correlationId,
  });

  const notice = await prisma.notice.findFirst({
    where: {
      id: noticeId,
      firmId,
      deletedAt: null,
    },
  });

  if (!notice) {
    throw new NoticeNotFoundError(noticeId);
  }

  const oldStatus = notice.status;

  const updated = await prisma.notice.update({
    where: { id: noticeId },
    data: { status: status as any },
  });

  log.info({ oldStatus, newStatus: status }, 'Notice status updated');

  // Log activity
  await prisma.activityLog.create({
    data: {
      firmId,
      userId,
      action: 'notice.status_changed',
      entityType: 'Notice',
      entityId: notice.id,
      oldValues: { status: oldStatus },
      newValues: { status },
    },
  });

  return updated as Notice;
}

// ===========================================
// Delete Notice (Soft Delete)
// ===========================================

export async function deleteNotice(
  firmId: string,
  userId: string,
  role: FirmRole,
  noticeId: string,
  correlationId: string
): Promise<void> {
  const log = logger.child({
    module: 'notice',
    action: 'DELETE_NOTICE',
    firmId,
    noticeId,
    correlationId,
  });

  const notice = await prisma.notice.findFirst({
    where: {
      id: noticeId,
      firmId,
      deletedAt: null,
    },
  });

  if (!notice) {
    throw new NoticeNotFoundError(noticeId);
  }

  await prisma.notice.update({
    where: { id: noticeId },
    data: { deletedAt: new Date() },
  });

  log.info('Notice soft deleted');

  // Log activity
  await prisma.activityLog.create({
    data: {
      firmId,
      userId,
      action: 'notice.deleted',
      entityType: 'Notice',
      entityId: notice.id,
      oldValues: { title: notice.title },
    },
  });
}
