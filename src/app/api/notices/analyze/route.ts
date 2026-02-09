// ===========================================
// API Route - Notice Analyze
// ===========================================
// POST /api/notices/analyze - AI analysis of a notice
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import { analyzeNotice, NOTICE_DISCLAIMER } from '@/domain/notice';
import {
  isAINoticeEnabled,
  getAINoticeFeatureStatus,
} from '@/infrastructure/feature-flags/ai-notice.flag';
import { checkAICreditsLimit } from '@/services/subscription.service';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';

const AnalyzeRequestSchema = z.object({
  noticeId: z.string().min(1, 'Notice ID is required'),
});

export const POST = withAuth(async (request, { auth }) => {
  const correlationId = uuidv4();

  try {
    // Check feature flag
    if (!isAINoticeEnabled()) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'FEATURE_DISABLED',
            message: 'AI notice analysis is temporarily disabled',
          },
        },
        { status: 503 }
      );
    }

    // Check AI credits
    const creditCheck = await checkAICreditsLimit(auth.firmId);
    if (!creditCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'AI_CREDITS_EXHAUSTED',
            message: creditCheck.reason,
            upgradeRequired: true,
            currentUsage: creditCheck.currentUsage,
            limit: creditCheck.limit,
          },
        },
        { status: 403 }
      );
    }

    // Parse request body
    const body = await request.json();
    const validation = AnalyzeRequestSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: validation.error.errors[0].message,
          },
        },
        { status: 400 }
      );
    }

    const { noticeId } = validation.data;

    // Perform AI analysis
    const result = await analyzeNotice(
      auth.firmId,
      auth.userId,
      auth.firmRole as any,
      noticeId,
      correlationId
    );

    return NextResponse.json({
      success: true,
      data: {
        analysisId: result.analysisId,
        summary: result.summary,
        sections: result.sections,
        deadlines: result.deadlines,
        actionChecklist: result.actionChecklist,
        keyPoints: result.keyPoints,
        riskLevel: result.riskLevel,
        disclaimer: result.disclaimer,
      },
      meta: {
        correlationId,
        tokensUsed: result.tokensUsed,
        processingTime: result.processingTime,
        // IMPORTANT: Always remind that human review is required
        humanReviewRequired: true,
      },
    });
  } catch (error) {
    console.error('Error analyzing notice:', error);

    // Handle specific errors
    if (error instanceof Error) {
      if (error.name === 'NoticeNotFoundError') {
        return NextResponse.json(
          {
            success: false,
            error: { code: 'NOT_FOUND', message: 'Notice not found' },
          },
          { status: 404 }
        );
      }
      if (error.name === 'NoticeTextExtractionError') {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: 'NO_TEXT_CONTENT',
              message: 'Notice has no extractable text for analysis',
            },
          },
          { status: 400 }
        );
      }
      if (error.name === 'UnauthorizedNoticeAccessError') {
        return NextResponse.json(
          {
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'You do not have permission to analyze this notice' },
          },
          { status: 403 }
        );
      }
      if (error.name === 'AIAnalysisError') {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: 'AI_ERROR',
              message: error.message,
              suggestion: 'Please try again or contact support if the problem persists',
            },
          },
          { status: 500 }
        );
      }
      if (error.name === 'GuardrailViolationError') {
        return NextResponse.json(
          {
            success: false,
            error: {
              code: 'SAFETY_CHECK_FAILED',
              message: 'AI output did not pass safety checks. Please review the notice manually.',
              disclaimer: NOTICE_DISCLAIMER,
            },
          },
          { status: 422 }
        );
      }
    }

    return NextResponse.json(
      {
        success: false,
        error: {
          code: 'ANALYSIS_ERROR',
          message: error instanceof Error ? error.message : 'Failed to analyze notice',
          suggestion: 'Please review the notice manually and consult a qualified CA.',
        },
        meta: { correlationId },
      },
      { status: 500 }
    );
  }
}, { requiredPermission: 'notices.ai' });

// GET /api/notices/analyze/status - Check AI feature status
export const GET = withAuth(async (request, { auth }) => {
  const featureStatus = getAINoticeFeatureStatus();
  const creditCheck = await checkAICreditsLimit(auth.firmId);

  return NextResponse.json({
    success: true,
    data: {
      aiEnabled: featureStatus.aiNoticeEnabled,
      creditsAvailable: creditCheck.allowed,
      creditsUsed: creditCheck.currentUsage,
      creditsLimit: creditCheck.limit,
      disclaimer: NOTICE_DISCLAIMER,
    },
  });
}, { requiredPermission: 'notices.view' });
