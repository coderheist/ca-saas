// ===========================================
// AI Notice Summarizer Service
// ===========================================
// Extracts text from uploaded PDFs and uses AI
// to generate summaries with actionable insights
// ===========================================

import OpenAI from 'openai';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { prisma } from '@/lib/prisma';
import type { NoticeSummary, AIProcessingResult } from '@/types';
import { AIFeature, RiskLevel } from '@prisma/client';

// Initialize AI clients
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_AI_API_KEY || '');

// ===========================================
// Prompt Templates (Versioned)
// ===========================================

const PROMPT_VERSION = 'v1.2';

const SYSTEM_PROMPT = `You are an expert assistant for Indian Chartered Accountants. Your task is to analyze government notices (Income Tax, GST, ROC, etc.) and provide structured summaries.

IMPORTANT GUIDELINES:
1. Extract factual information only from the notice
2. DO NOT provide legal advice or opinions
3. DO NOT interpret the law or suggest legal strategies
4. Focus on summarizing WHAT the notice says, not what the client SHOULD do legally
5. Action items should be administrative (gather documents, prepare response, etc.)
6. Always recommend consulting a qualified professional for legal interpretation
7. Be accurate with dates, amounts, and reference numbers
8. Identify the risk level based on notice type and deadlines

RESPONSE FORMAT (JSON):
{
  "title": "Brief title summarizing the notice",
  "department": "INCOME_TAX | GST | ROC | CUSTOMS | FEMA | OTHER",
  "noticeType": "INTIMATION | SCRUTINY | ASSESSMENT | DEMAND | PENALTY | RECTIFICATION | APPEAL | REFUND | QUERY | SHOW_CAUSE | OTHER",
  "referenceNumber": "DIN/Reference number if present",
  "assessmentYear": "AY if applicable",
  "issueDate": "Date of issue (YYYY-MM-DD)",
  "dueDate": "Response deadline if mentioned (YYYY-MM-DD)",
  "summary": "2-3 paragraph summary of the notice content",
  "keyPoints": ["Array of key points from the notice"],
  "actionItems": [
    {
      "action": "Specific administrative action to take",
      "deadline": "YYYY-MM-DD or null",
      "priority": "low | medium | high | urgent"
    }
  ],
  "riskLevel": "LOW | MEDIUM | HIGH | CRITICAL",
  "disclaimer": "This is an AI-generated summary for informational purposes only. It does not constitute legal or professional advice. Please consult a qualified Chartered Accountant or legal professional for specific guidance on this notice."
}`;

const USER_PROMPT_TEMPLATE = `Analyze the following government notice and provide a structured summary in the specified JSON format.

NOTICE TEXT:
---
{notice_text}
---

Remember:
- Extract only factual information
- Do not provide legal advice
- Recommend professional consultation
- Be precise with dates and amounts`;

// ===========================================
// Main Summarization Function
// ===========================================

export async function summarizeNotice(
  noticeText: string,
  firmId: string,
  userId: string,
  preferredModel: 'openai' | 'gemini' = 'openai'
): Promise<AIProcessingResult> {
  const startTime = Date.now();

  try {
    // Validate input
    if (!noticeText || noticeText.trim().length < 50) {
      return {
        success: false,
        error: 'Notice text is too short or empty. Please provide valid notice content.',
        tokensUsed: 0,
        processingTime: Date.now() - startTime,
      };
    }
    // Truncate if too long (to manage costs)
    const maxLength = 15000;
    const truncatedText =
      noticeText.length > maxLength
        ? noticeText.substring(0, maxLength) + '\n[Notice truncated for processing]'
        : noticeText;

    let summary: NoticeSummary;
    let tokensUsed: number;

    if (preferredModel === 'gemini' && process.env.GOOGLE_AI_API_KEY) {
      const result = await processWithGemini(truncatedText);
      summary = result.summary;
      tokensUsed = result.tokensUsed;
    } else {
      const result = await processWithOpenAI(truncatedText);
      summary = result.summary;
      tokensUsed = result.tokensUsed;
    }

    // Log AI usage for audit and billing
    await logAIUsage(
      firmId,
      userId,
      preferredModel === 'gemini' ? 'gemini-pro' : 'gpt-4-turbo-preview',
      tokensUsed,
      Date.now() - startTime,
      true
    );

    return {
      success: true,
      summary,
      tokensUsed,
      processingTime: Date.now() - startTime,
    };
  } catch (error) {
    console.error('Notice summarization error:', error);

    // Log failed attempt
    await logAIUsage(
      firmId,
      userId,
      preferredModel === 'gemini' ? 'gemini-pro' : 'gpt-4-turbo-preview',
      0,
      Date.now() - startTime,
      false,
      error instanceof Error ? error.message : 'Unknown error'
    );

    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to process notice',
      tokensUsed: 0,
      processingTime: Date.now() - startTime,
    };
  }
}

// ===========================================
// OpenAI Processing
// ===========================================

async function processWithOpenAI(noticeText: string): Promise<{
  summary: NoticeSummary;
  tokensUsed: number;
}> {
  const userPrompt = USER_PROMPT_TEMPLATE.replace('{notice_text}', noticeText);

  const response = await openai.chat.completions.create({
    model: 'gpt-4-turbo-preview',
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userPrompt },
    ],
    temperature: 0.3, // Lower temperature for more consistent outputs
    max_tokens: 2000,
    response_format: { type: 'json_object' },
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error('No response from OpenAI');
  }

  const parsed = JSON.parse(content) as NoticeSummary;
  const tokensUsed =
    (response.usage?.prompt_tokens || 0) + (response.usage?.completion_tokens || 0);

  // Validate and sanitize the response
  return {
    summary: validateAndSanitizeSummary(parsed),
    tokensUsed,
  };
}

// ===========================================
// Gemini Processing
// ===========================================

async function processWithGemini(noticeText: string): Promise<{
  summary: NoticeSummary;
  tokensUsed: number;
}> {
  const model = genAI.getGenerativeModel({ model: 'gemini-pro' });

  const userPrompt = USER_PROMPT_TEMPLATE.replace('{notice_text}', noticeText);
  const fullPrompt = `${SYSTEM_PROMPT}\n\n${userPrompt}`;

  const result = await model.generateContent(fullPrompt);
  const response = await result.response;
  const text = response.text();

  // Extract JSON from response (Gemini might include markdown)
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('Could not parse Gemini response as JSON');
  }

  const parsed = JSON.parse(jsonMatch[0]) as NoticeSummary;

  // Estimate tokens (Gemini doesn't provide exact count)
  const estimatedTokens = Math.ceil((noticeText.length + text.length) / 4);

  return {
    summary: validateAndSanitizeSummary(parsed),
    tokensUsed: estimatedTokens,
  };
}

// ===========================================
// Validation & Sanitization
// ===========================================

function validateAndSanitizeSummary(raw: Partial<NoticeSummary>): NoticeSummary {
  // Ensure all required fields exist with defaults
  const summary: NoticeSummary = {
    title: raw.title || 'Government Notice',
    department: validateDepartment(raw.department),
    noticeType: raw.noticeType || 'OTHER',
    referenceNumber: raw.referenceNumber || undefined,
    assessmentYear: raw.assessmentYear || undefined,
    issueDate: raw.issueDate || undefined,
    dueDate: raw.dueDate || undefined,
    summary: raw.summary || 'Unable to generate summary. Please review the notice manually.',
    keyPoints: Array.isArray(raw.keyPoints) ? raw.keyPoints : [],
    actionItems: validateActionItems(raw.actionItems),
    riskLevel: validateRiskLevel(raw.riskLevel),
    disclaimer:
      'This is an AI-generated summary for informational purposes only. It does not constitute legal or professional advice. Please consult a qualified Chartered Accountant or legal professional for specific guidance on this notice.',
  };

  // Remove any potentially harmful content
  summary.summary = sanitizeText(summary.summary);
  summary.keyPoints = summary.keyPoints.map(sanitizeText);

  return summary;
}

function validateDepartment(dept: string | undefined): string {
  const validDepts = ['INCOME_TAX', 'GST', 'ROC', 'CUSTOMS', 'FEMA', 'OTHER'];
  return validDepts.includes(dept || '') ? dept! : 'OTHER';
}

function validateRiskLevel(level: string | undefined): RiskLevel {
  const validLevels: RiskLevel[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
  return validLevels.includes(level as RiskLevel) ? (level as RiskLevel) : 'MEDIUM';
}

function validateActionItems(
  items: unknown
): NoticeSummary['actionItems'] {
  if (!Array.isArray(items)) return [];

  return items
    .filter((item): item is { action: string; deadline?: string; priority?: string } =>
      typeof item === 'object' && item !== null && 'action' in item
    )
    .map((item) => ({
      action: sanitizeText(item.action),
      deadline: item.deadline || undefined,
      priority: (['low', 'medium', 'high', 'urgent'].includes(item.priority || '')
        ? item.priority
        : 'medium') as 'low' | 'medium' | 'high' | 'urgent',
    }));
}

function sanitizeText(text: string): string {
  // Remove any potential injection attempts or harmful content
  return text
    .replace(/<[^>]*>/g, '') // Remove HTML tags
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .trim();
}

// ===========================================
// AI Usage Logging
// ===========================================

async function logAIUsage(
  firmId: string,
  userId: string,
  model: string,
  tokensUsed: number,
  responseTime: number,
  success: boolean,
  errorMessage?: string
) {
  try {
    // Estimate cost (approximate pricing)
    const costPerToken = model.includes('gpt-4') ? 0.00003 : 0.000001;
    const estimatedCost = tokensUsed * costPerToken;

    await prisma.aILog.create({
      data: {
        firmId,
        userId,
        feature: AIFeature.NOTICE_SUMMARIZER,
        model,
        promptTemplate: `notice-summarizer-${PROMPT_VERSION}`,
        inputTokens: Math.ceil(tokensUsed * 0.7), // Approximate split
        outputTokens: Math.ceil(tokensUsed * 0.3),
        responseTime,
        success,
        errorMessage,
        estimatedCost,
      },
    });

    // Update subscription AI credits usage
    await prisma.subscription.updateMany({
      where: { firmId },
      data: {
        aiCreditsUsed: {
          increment: 1, // 1 credit per summarization
        },
      },
    });
  } catch (error) {
    console.error('Failed to log AI usage:', error);
    // Don't throw - logging failure shouldn't break the main flow
  }
}

// ===========================================
// PDF Text Extraction
// ===========================================

export async function extractTextFromPDF(buffer: Buffer): Promise<string> {
  // Dynamic import for pdf-parse (CommonJS module)
  const pdfParse = (await import('pdf-parse')).default;

  try {
    const data = await pdfParse(buffer);
    return data.text;
  } catch (error) {
    console.error('PDF extraction error:', error);
    throw new Error('Failed to extract text from PDF. Please ensure the file is a valid PDF.');
  }
}

// ===========================================
// Save Notice to Database
// ===========================================

export async function saveNoticeWithSummary(
  firmId: string,
  clientId: string,
  fileUrl: string,
  fileName: string,
  summary: NoticeSummary,
  userId: string,
  aiMetadata: { tokensUsed: number; processingTime: number; aiModel: string }
) {
  return prisma.$transaction(async (tx) => {
    // Create the notice
    const notice = await tx.notice.create({
      data: {
        firmId,
        clientId,
        title: summary.title,
        noticeType: summary.noticeType as any,
        department: summary.department as any,
        referenceNumber: summary.referenceNumber,
        assessmentYear: summary.assessmentYear,
        noticeDate: summary.issueDate ? new Date(summary.issueDate) : null,
        receivedDate: new Date(),
        dueDate: summary.dueDate ? new Date(summary.dueDate) : null,
        originalFileUrl: fileUrl,
        originalFileName: fileName,
        uploadedById: userId,
        status: 'RECEIVED',
      },
    });

    // Create the AI analysis
    await tx.noticeAnalysis.create({
      data: {
        noticeId: notice.id,
        summary: summary.summary,
        sections: [],
        deadlines: summary.actionItems
          .filter((item) => item.deadline)
          .map((item) => ({ action: item.action, deadline: item.deadline })),
        actionChecklist: summary.actionItems,
        keyPoints: summary.keyPoints,
        riskLevel: summary.riskLevel,
        aiModel: aiMetadata.aiModel,
        promptVersion: '1.0',
        tokensUsed: aiMetadata.tokensUsed,
        processingTime: aiMetadata.processingTime,
        createdById: userId,
      },
    });

    return notice;
  });
}
