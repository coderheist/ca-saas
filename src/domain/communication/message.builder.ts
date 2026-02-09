// ===========================================
// Communication Domain - Message Builder
// ===========================================
// Builds professional, neutral email messages
// ===========================================

import { ComplianceTask, Client, ComplianceTaskType } from '@prisma/client';
import { MessageContent } from './communication.types';

// ===========================================
// Task Type Labels
// ===========================================

const TASK_TYPE_LABELS: Partial<Record<ComplianceTaskType, string>> = {
  GSTR1_FILING: 'GSTR-1 Filing',
  GSTR3B_FILING: 'GSTR-3B Filing',
  GSTR9_FILING: 'GSTR-9 Annual Return',
  GSTR9C_FILING: 'GSTR-9C Reconciliation Statement',
  GST_RECONCILIATION: 'GST Reconciliation',
  GST_PAYMENT: 'GST Payment',
  ITR_FILING: 'Income Tax Return Filing',
  ADVANCE_TAX: 'Advance Tax Payment',
  TDS_RETURN: 'TDS Return Filing',
  TDS_PAYMENT: 'TDS Payment',
  ANNUAL_RETURN: 'Annual Return Filing',
  BOARD_MEETING: 'Board Meeting Compliance',
  AGM: 'Annual General Meeting',
  NOTICE_RESPONSE: 'Notice Response',
  AUDIT: 'Audit',
  CUSTOM: 'Compliance Task',
};

function getTaskTypeLabel(taskType: ComplianceTaskType): string {
  return TASK_TYPE_LABELS[taskType] || 'Compliance Task';
}

// ===========================================
// Reminder Message Builder
// ===========================================

export function buildReminderMessage(
  task: ComplianceTask,
  client: Client,
  firmName: string,
  uploadLink?: string
): MessageContent {
  const taskLabel = TASK_TYPE_LABELS[task.taskType] || 'Compliance Task';
  const dueDate = formatDate(task.dueDate);
  const period = task.period ? formatPeriod(task.period) : '';
  
  const subject = `Action Required: ${taskLabel}${period ? ` for ${period}` : ''} - Due ${dueDate}`;
  
  const body = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: #f8f9fa; padding: 15px; border-radius: 5px; margin-bottom: 20px; }
    .content { padding: 0 15px; }
    .cta-button { display: inline-block; background: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; margin: 20px 0; }
    .footer { margin-top: 30px; padding-top: 20px; border-top: 1px solid #eee; font-size: 12px; color: #666; }
    .task-details { background: #f0f9ff; padding: 15px; border-radius: 5px; margin: 15px 0; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <strong>${firmName}</strong>
    </div>
    
    <div class="content">
      <p>Dear ${client.contactPerson},</p>
      
      <p>This is a reminder regarding an upcoming compliance deadline for <strong>${client.businessName}</strong>.</p>
      
      <div class="task-details">
        <strong>Task:</strong> ${taskLabel}<br>
        ${period ? `<strong>Period:</strong> ${period}<br>` : ''}
        <strong>Due Date:</strong> ${dueDate}
      </div>
      
      ${task.description ? `<p>${task.description}</p>` : ''}
      
      <p>Please ensure that all required documents and information are submitted before the due date to avoid any penalties or late fees.</p>
      
      ${uploadLink ? `
      <p>
        <a href="${uploadLink}" class="cta-button">Upload Documents</a>
      </p>
      ` : ''}
      
      <p>If you have already submitted the required documents or have any questions, please contact us.</p>
      
      <p>Thank you for your prompt attention to this matter.</p>
    </div>
    
    <div class="footer">
      <p>This is an automated reminder from ${firmName}. Please do not reply to this email.</p>
    </div>
  </div>
</body>
</html>
`;

  const textBody = `
${firmName}

Dear ${client.contactPerson},

This is a reminder regarding an upcoming compliance deadline for ${client.businessName}.

Task: ${taskLabel}
${period ? `Period: ${period}` : ''}
Due Date: ${dueDate}

${task.description || ''}

Please ensure that all required documents and information are submitted before the due date to avoid any penalties or late fees.

${uploadLink ? `Upload Documents: ${uploadLink}` : ''}

If you have already submitted the required documents or have any questions, please contact us.

Thank you for your prompt attention to this matter.

---
This is an automated reminder from ${firmName}. Please do not reply to this email.
`;

  return { subject, body, textBody };
}

// ===========================================
// Escalation Message Builder
// ===========================================

export function buildEscalationMessage(
  task: ComplianceTask,
  client: Client,
  firmName: string,
  recipientName: string,
  daysOverdue: number,
  reminderCount: number
): MessageContent {
  const taskLabel = TASK_TYPE_LABELS[task.taskType] || 'Compliance Task';
  const dueDate = formatDate(task.dueDate);
  const period = task.period ? formatPeriod(task.period) : '';
  
  const subject = `⚠️ Overdue: ${taskLabel} for ${client.businessName} - ${daysOverdue} day(s) past due`;
  
  const body = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: #fef2f2; padding: 15px; border-radius: 5px; margin-bottom: 20px; border-left: 4px solid #dc2626; }
    .content { padding: 0 15px; }
    .alert-box { background: #fef2f2; padding: 15px; border-radius: 5px; margin: 15px 0; border: 1px solid #fecaca; }
    .task-details { background: #f8f9fa; padding: 15px; border-radius: 5px; margin: 15px 0; }
    .footer { margin-top: 30px; padding-top: 20px; border-top: 1px solid #eee; font-size: 12px; color: #666; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <strong>⚠️ Escalation Notice</strong>
    </div>
    
    <div class="content">
      <p>Dear ${recipientName},</p>
      
      <div class="alert-box">
        <strong>A compliance task is overdue and requires immediate attention.</strong>
      </div>
      
      <div class="task-details">
        <strong>Client:</strong> ${client.businessName}<br>
        <strong>Task:</strong> ${taskLabel}<br>
        ${period ? `<strong>Period:</strong> ${period}<br>` : ''}
        <strong>Due Date:</strong> ${dueDate}<br>
        <strong>Days Overdue:</strong> ${daysOverdue}<br>
        <strong>Reminders Sent:</strong> ${reminderCount}
      </div>
      
      <p>The client has been sent ${reminderCount} reminder(s) but the task remains incomplete. This may require direct follow-up.</p>
      
      <p><strong>Recommended Actions:</strong></p>
      <ul>
        <li>Contact the client directly via phone</li>
        <li>Verify if documents were submitted through alternative channels</li>
        <li>Check if there are any blockers preventing completion</li>
      </ul>
    </div>
    
    <div class="footer">
      <p>This is an automated escalation from ${firmName}.</p>
    </div>
  </div>
</body>
</html>
`;

  const textBody = `
⚠️ ESCALATION NOTICE

Dear ${recipientName},

A compliance task is overdue and requires immediate attention.

Client: ${client.businessName}
Task: ${taskLabel}
${period ? `Period: ${period}` : ''}
Due Date: ${dueDate}
Days Overdue: ${daysOverdue}
Reminders Sent: ${reminderCount}

The client has been sent ${reminderCount} reminder(s) but the task remains incomplete. This may require direct follow-up.

Recommended Actions:
- Contact the client directly via phone
- Verify if documents were submitted through alternative channels
- Check if there are any blockers preventing completion

---
This is an automated escalation from ${firmName}.
`;

  return { subject, body, textBody };
}

// ===========================================
// Confirmation Message Builder
// ===========================================

export function buildConfirmationMessage(
  task: ComplianceTask,
  client: Client,
  firmName: string
): MessageContent {
  const taskLabel = TASK_TYPE_LABELS[task.taskType] || 'Compliance Task';
  const period = task.period ? formatPeriod(task.period) : '';
  
  const subject = `✅ Completed: ${taskLabel}${period ? ` for ${period}` : ''}`;
  
  const body = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: #f0fdf4; padding: 15px; border-radius: 5px; margin-bottom: 20px; border-left: 4px solid #16a34a; }
    .content { padding: 0 15px; }
    .success-box { background: #f0fdf4; padding: 15px; border-radius: 5px; margin: 15px 0; text-align: center; }
    .footer { margin-top: 30px; padding-top: 20px; border-top: 1px solid #eee; font-size: 12px; color: #666; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <strong>${firmName}</strong>
    </div>
    
    <div class="content">
      <p>Dear ${client.contactPerson},</p>
      
      <div class="success-box">
        <h2 style="color: #16a34a; margin: 0;">✅ Task Completed</h2>
        <p style="margin: 10px 0 0 0;">${taskLabel}${period ? ` for ${period}` : ''}</p>
      </div>
      
      <p>Thank you for completing the required compliance task for <strong>${client.businessName}</strong>.</p>
      
      <p>If you have any questions, please don't hesitate to contact us.</p>
    </div>
    
    <div class="footer">
      <p>This is an automated notification from ${firmName}.</p>
    </div>
  </div>
</body>
</html>
`;

  const textBody = `
${firmName}

Dear ${client.contactPerson},

✅ Task Completed: ${taskLabel}${period ? ` for ${period}` : ''}

Thank you for completing the required compliance task for ${client.businessName}.

If you have any questions, please don't hesitate to contact us.

---
This is an automated notification from ${firmName}.
`;

  return { subject, body, textBody };
}

// ===========================================
// Utility Functions
// ===========================================

function formatDate(date: Date): string {
  return new Date(date).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatPeriod(period: string): string {
  // Handle different period formats
  // YYYY-MM -> "January 2025"
  // YYYY -> "FY 2024-25"
  // YYYY-Q1 -> "Q1 2025"
  
  if (period.match(/^\d{4}-\d{2}$/)) {
    const [year, month] = period.split('-');
    const date = new Date(parseInt(year), parseInt(month) - 1);
    return date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  }
  
  if (period.match(/^\d{4}$/)) {
    const year = parseInt(period);
    return `FY ${year}-${(year + 1).toString().slice(-2)}`;
  }
  
  if (period.match(/^\d{4}-Q[1-4]$/)) {
    return period.replace('-', ' ');
  }
  
  return period;
}
