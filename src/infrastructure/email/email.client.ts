// ===========================================
// Email Infrastructure - Email Client
// ===========================================
// Abstracted email sending with support for
// multiple providers (Resend, Postmark, etc.)
// ===========================================

import { logger } from '@/infrastructure/logging/logger';
import { SendResult, EmailMessage } from '@/domain/communication/communication.types';

// ===========================================
// Configuration
// ===========================================

interface EmailConfig {
  provider: 'resend' | 'postmark' | 'console';
  apiKey?: string;
  defaultFrom: string;
}

function getEmailConfig(): EmailConfig {
  const provider = (process.env.EMAIL_PROVIDER as EmailConfig['provider']) || 'console';
  
  return {
    provider,
    apiKey: process.env.EMAIL_API_KEY || process.env.RESEND_API_KEY,
    defaultFrom: process.env.EMAIL_FROM || 'CAFlow <noreply@caflow.ai>',
  };
}

// ===========================================
// Email Client
// ===========================================

export async function sendEmail(message: EmailMessage): Promise<SendResult> {
  const config = getEmailConfig();
  const log = logger.child({
    module: 'email',
    action: 'SEND_EMAIL',
    provider: config.provider,
    to: message.to,
  });

  try {
    switch (config.provider) {
      case 'resend':
        return await sendWithResend(message, config);
      case 'postmark':
        return await sendWithPostmark(message, config);
      case 'console':
      default:
        return await sendToConsole(message, log);
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    log.error({ error: errorMessage }, 'Failed to send email');
    return { success: false, error: errorMessage };
  }
}

// ===========================================
// Resend Provider
// ===========================================

async function sendWithResend(
  message: EmailMessage,
  config: EmailConfig
): Promise<SendResult> {
  if (!config.apiKey) {
    return { success: false, error: 'Resend API key not configured' };
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: config.defaultFrom,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
      reply_to: message.replyTo,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    return { success: false, error: `Resend error: ${error}` };
  }

  const data = await response.json();
  return { success: true, messageId: data.id };
}

// ===========================================
// Postmark Provider
// ===========================================

async function sendWithPostmark(
  message: EmailMessage,
  config: EmailConfig
): Promise<SendResult> {
  if (!config.apiKey) {
    return { success: false, error: 'Postmark API key not configured' };
  }

  const response = await fetch('https://api.postmarkapp.com/email', {
    method: 'POST',
    headers: {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
      'X-Postmark-Server-Token': config.apiKey,
    },
    body: JSON.stringify({
      From: config.defaultFrom,
      To: message.to,
      Subject: message.subject,
      HtmlBody: message.html,
      TextBody: message.text,
      ReplyTo: message.replyTo,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    return { success: false, error: `Postmark error: ${error}` };
  }

  const data = await response.json();
  return { success: true, messageId: data.MessageID };
}

// ===========================================
// Console Provider (Development)
// ===========================================

async function sendToConsole(
  message: EmailMessage,
  log: ReturnType<typeof logger.child>
): Promise<SendResult> {
  log.info({
    to: message.to,
    subject: message.subject,
    replyTo: message.replyTo,
  }, 'EMAIL (console mode - not actually sent)');
  
  // Log the email content in development
  console.log('\n========== EMAIL ==========');
  console.log(`To: ${message.to}`);
  console.log(`Subject: ${message.subject}`);
  console.log(`Reply-To: ${message.replyTo || 'N/A'}`);
  console.log('------- TEXT -------');
  console.log(message.text);
  console.log('============================\n');

  // Simulate a message ID
  const messageId = `console-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  return { success: true, messageId };
}

// ===========================================
// Email Validation
// ===========================================

export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

// ===========================================
// Batch Email Sending
// ===========================================

export async function sendBatchEmails(
  messages: EmailMessage[],
  options: { delayMs?: number; maxConcurrent?: number } = {}
): Promise<Map<string, SendResult>> {
  const { delayMs = 100, maxConcurrent = 5 } = options;
  const results = new Map<string, SendResult>();
  
  // Process in batches
  for (let i = 0; i < messages.length; i += maxConcurrent) {
    const batch = messages.slice(i, i + maxConcurrent);
    
    const batchResults = await Promise.all(
      batch.map(async (msg) => {
        const result = await sendEmail(msg);
        return { to: msg.to, result };
      })
    );
    
    batchResults.forEach(({ to, result }) => {
      results.set(to, result);
    });
    
    // Delay between batches
    if (i + maxConcurrent < messages.length) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  
  return results;
}
