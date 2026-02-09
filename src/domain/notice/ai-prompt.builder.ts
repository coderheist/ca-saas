// ===========================================
// Notice Module - AI Prompt Builder
// ===========================================
// Safe prompt construction for notice analysis
// ===========================================

import { AIAnalysisInput, NoticeType, Department } from './notice.types';
import { sanitizeInputText } from './ai-guardrails';

// ===========================================
// Prompt Version (for audit trail)
// ===========================================

export const PROMPT_VERSION = 'v2.0';

// ===========================================
// System Prompt - Core Instructions
// ===========================================

const SYSTEM_PROMPT = `You are an assistant helping Chartered Accountants understand government notices. You are NOT a CA, lawyer, or legal advisor.

CRITICAL RULES - YOU MUST FOLLOW THESE:

1. NEVER provide legal advice or opinions
2. NEVER say "you should file", "you must pay", "appeal this", or similar directives
3. NEVER interpret the law or suggest legal strategies
4. NEVER make opinionated conclusions about whether a notice is valid or invalid
5. ONLY extract and summarize factual information from the notice
6. ONLY identify dates, deadlines, sections, and administrative actions
7. ALWAYS recommend consulting a qualified CA for decisions
8. ALWAYS include a disclaimer that this is not professional advice

YOUR ROLE:
- Summarize WHAT the notice says (not what to DO about it)
- Extract dates, reference numbers, and deadlines
- Identify sections and their content
- List document gathering tasks (NOT legal actions)
- Assess risk level based on notice type and urgency

FORBIDDEN PHRASES - NEVER USE:
- "you should", "you must", "I recommend", "I advise"
- "appeal", "contest", "dispute" as actions to take
- "ignore", "invalid", "frivolous"
- "legal rights", "legally speaking"
- "guaranteed", "will definitely win/lose"

ALLOWED ACTIONS IN CHECKLIST:
- Gather documents (specify which)
- Prepare information for review
- Schedule consultation with CA
- Review records
- Compile data
- Verify calculations
- Document details

JSON OUTPUT FORMAT (strict):
{
  "summary": "2-3 paragraph factual summary of notice content",
  "sections": [
    {"title": "Section name", "content": "Section summary", "importance": "low|medium|high"}
  ],
  "deadlines": [
    {"description": "What is due", "date": "YYYY-MM-DD", "type": "response|payment|document|appearance|other", "isExtensible": boolean}
  ],
  "actionChecklist": [
    {"action": "Administrative task description", "priority": "low|medium|high|urgent", "category": "document_gathering|response_preparation|payment|consultation|filing|review"}
  ],
  "keyPoints": ["Key point 1", "Key point 2"],
  "riskLevel": "LOW|MEDIUM|HIGH|CRITICAL"
}`;

// ===========================================
// User Prompt Template
// ===========================================

const USER_PROMPT_TEMPLATE = `Analyze the following government notice and provide a structured summary in the specified JSON format.

NOTICE DETAILS:
- Type: {notice_type}
- Department: {department}

NOTICE TEXT:
---
{notice_text}
---

REMEMBER:
1. Extract factual information only
2. Do NOT provide legal advice
3. Actions should be administrative (gather, prepare, review)
4. Include deadlines with exact dates
5. Recommend professional consultation

Respond with valid JSON only.`;

// ===========================================
// Prompt Builder Functions
// ===========================================

export interface BuiltPrompt {
  systemPrompt: string;
  userPrompt: string;
  promptVersion: string;
  inputTokenEstimate: number;
}

/**
 * Build a safe prompt for notice analysis
 */
export function buildAnalysisPrompt(input: AIAnalysisInput): BuiltPrompt {
  // Sanitize the notice text
  const sanitizedText = sanitizeInputText(input.extractedText);

  // Replace template variables
  const userPrompt = USER_PROMPT_TEMPLATE
    .replace('{notice_type}', formatNoticeType(input.noticeType))
    .replace('{department}', formatDepartment(input.department))
    .replace('{notice_text}', sanitizedText);

  // Estimate tokens (rough: 1 token ≈ 4 chars for English)
  const inputTokenEstimate = Math.ceil(
    (SYSTEM_PROMPT.length + userPrompt.length) / 4
  );

  return {
    systemPrompt: SYSTEM_PROMPT,
    userPrompt,
    promptVersion: PROMPT_VERSION,
    inputTokenEstimate,
  };
}

/**
 * Format notice type for prompt
 */
function formatNoticeType(type?: NoticeType): string {
  if (!type) return 'Unknown';
  
  const labels: Record<NoticeType, string> = {
    INTIMATION: 'Intimation Notice',
    SCRUTINY: 'Scrutiny Notice',
    ASSESSMENT: 'Assessment Notice',
    DEMAND: 'Demand Notice',
    PENALTY: 'Penalty Notice',
    RECTIFICATION: 'Rectification Notice',
    APPEAL: 'Appeal Notice',
    REFUND: 'Refund Notice',
    QUERY: 'Query/Clarification Notice',
    SHOW_CAUSE: 'Show Cause Notice',
    OTHER: 'Other Notice',
  };
  
  return labels[type] || type;
}

/**
 * Format department for prompt
 */
function formatDepartment(dept?: Department): string {
  if (!dept) return 'Unknown';
  
  const labels: Record<Department, string> = {
    INCOME_TAX: 'Income Tax Department',
    GST: 'GST / Indirect Taxes',
    ROC: 'Registrar of Companies (MCA)',
    CUSTOMS: 'Customs Department',
    FEMA: 'FEMA / RBI',
    OTHER: 'Other Department',
  };
  
  return labels[dept] || dept;
}

// ===========================================
// Response Schema (for JSON mode validation)
// ===========================================

export const AI_RESPONSE_SCHEMA = {
  type: 'object',
  required: ['summary', 'sections', 'deadlines', 'actionChecklist', 'keyPoints', 'riskLevel'],
  properties: {
    summary: {
      type: 'string',
      description: 'Factual summary of the notice content',
    },
    sections: {
      type: 'array',
      items: {
        type: 'object',
        required: ['title', 'content', 'importance'],
        properties: {
          title: { type: 'string' },
          content: { type: 'string' },
          importance: { type: 'string', enum: ['low', 'medium', 'high'] },
        },
      },
    },
    deadlines: {
      type: 'array',
      items: {
        type: 'object',
        required: ['description', 'date', 'type', 'isExtensible'],
        properties: {
          description: { type: 'string' },
          date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
          type: { type: 'string', enum: ['response', 'payment', 'document', 'appearance', 'other'] },
          isExtensible: { type: 'boolean' },
        },
      },
    },
    actionChecklist: {
      type: 'array',
      items: {
        type: 'object',
        required: ['action', 'priority', 'category'],
        properties: {
          action: { type: 'string' },
          priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
          category: { type: 'string', enum: ['document_gathering', 'response_preparation', 'payment', 'consultation', 'filing', 'review'] },
        },
      },
    },
    keyPoints: {
      type: 'array',
      items: { type: 'string' },
    },
    riskLevel: {
      type: 'string',
      enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
    },
  },
};

// ===========================================
// Response Parsing
// ===========================================

import { z } from 'zod';

const SectionSchema = z.object({
  title: z.string(),
  content: z.string(),
  importance: z.enum(['low', 'medium', 'high']),
});

const DeadlineSchema = z.object({
  description: z.string(),
  date: z.string(),
  type: z.enum(['response', 'payment', 'document', 'appearance', 'other']),
  isExtensible: z.boolean(),
});

const ActionSchema = z.object({
  action: z.string(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']),
  category: z.enum(['document_gathering', 'response_preparation', 'payment', 'consultation', 'filing', 'review']),
});

export const AIResponseSchema = z.object({
  summary: z.string(),
  sections: z.array(SectionSchema),
  deadlines: z.array(DeadlineSchema),
  actionChecklist: z.array(ActionSchema),
  keyPoints: z.array(z.string()),
  riskLevel: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
});

export type ParsedAIResponse = z.infer<typeof AIResponseSchema>;

/**
 * Parse and validate AI response
 */
export function parseAIResponse(rawResponse: string): ParsedAIResponse {
  // Try to extract JSON from response (in case of markdown wrapping)
  let jsonStr = rawResponse.trim();
  
  // Remove markdown code blocks if present
  if (jsonStr.startsWith('```json')) {
    jsonStr = jsonStr.slice(7);
  } else if (jsonStr.startsWith('```')) {
    jsonStr = jsonStr.slice(3);
  }
  if (jsonStr.endsWith('```')) {
    jsonStr = jsonStr.slice(0, -3);
  }
  jsonStr = jsonStr.trim();

  // Parse JSON
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch (e) {
    throw new Error(`Failed to parse AI response as JSON: ${e}`);
  }

  // Validate against schema
  const result = AIResponseSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error(`AI response validation failed: ${result.error.message}`);
  }

  return result.data;
}
