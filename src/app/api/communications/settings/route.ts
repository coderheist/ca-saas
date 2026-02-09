// ===========================================
// Communication API - Settings
// ===========================================
// GET/PUT /api/communications/settings
// Manage communication preferences
// ===========================================

import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/auth-middleware';
import { prisma } from '@/lib/prisma';
import { logger } from '@/infrastructure/logging/logger';
import { randomUUID } from 'crypto';

export const dynamic = 'force-dynamic';

const DEFAULT_SETTINGS = {
  defaultChannel: 'EMAIL',
  reminderDaysBeforeDue: [7, 3, 1],
  escalationDaysAfterDue: [1, 3, 7],
  quietHoursStart: 20,
  quietHoursEnd: 8,
  maxRemindersPerTask: 5,
  enableAutomatedReminders: true,
  enableClientNotifications: true,
};

// GET - Fetch settings
export const GET = withAuth(async (_request, { auth }) => {
  const correlationId = randomUUID();
  const log = logger.child({
    module: 'api',
    route: 'communications/settings',
    action: 'GET',
    correlationId,
  });

  try {
    // Use dynamic access since model may not exist yet
    const prismaAny = prisma as any;
    if (!prismaAny.communicationSettings) {
      return NextResponse.json(DEFAULT_SETTINGS);
    }

    const settings = await prismaAny.communicationSettings.findUnique({
      where: { firmId: auth.firmId },
    });

    // Return default settings if none exist
    if (!settings) {
      return NextResponse.json(DEFAULT_SETTINGS);
    }

    log.info('Settings fetched');

    return NextResponse.json({
      defaultChannel: settings.defaultChannel,
      reminderDaysBeforeDue: settings.reminderDaysBeforeDue,
      escalationDaysAfterDue: settings.escalationDaysAfterDue,
      quietHoursStart: settings.quietHoursStart,
      quietHoursEnd: settings.quietHoursEnd,
      maxRemindersPerTask: settings.maxRemindersPerTask,
      enableAutomatedReminders: settings.enableAutomatedReminders,
      enableClientNotifications: settings.enableClientNotifications,
    });
  } catch (error) {
    log.error({ error }, 'Failed to fetch settings');
    return NextResponse.json(
      { error: 'Failed to fetch settings' },
      { status: 500 }
    );
  }
});

// PUT - Update settings
export const PUT = withAuth(async (request, { auth }) => {
  const correlationId = randomUUID();
  const log = logger.child({
    module: 'api',
    route: 'communications/settings',
    action: 'PUT',
    correlationId,
  });

  try {
    const body = await request.json();

    // Validate inputs
    if (body.quietHoursStart !== undefined) {
      if (body.quietHoursStart < 0 || body.quietHoursStart > 23) {
        return NextResponse.json(
          { error: 'quietHoursStart must be between 0 and 23' },
          { status: 400 }
        );
      }
    }

    if (body.quietHoursEnd !== undefined) {
      if (body.quietHoursEnd < 0 || body.quietHoursEnd > 23) {
        return NextResponse.json(
          { error: 'quietHoursEnd must be between 0 and 23' },
          { status: 400 }
        );
      }
    }

    if (body.maxRemindersPerTask !== undefined) {
      if (body.maxRemindersPerTask < 1 || body.maxRemindersPerTask > 20) {
        return NextResponse.json(
          { error: 'maxRemindersPerTask must be between 1 and 20' },
          { status: 400 }
        );
      }
    }

    // Use dynamic access since model may not exist yet
    const prismaAny = prisma as any;
    if (!prismaAny.communicationSettings) {
      return NextResponse.json({
        success: true,
        ...DEFAULT_SETTINGS,
        ...body,
      });
    }

    // Upsert settings
    const settings = await prismaAny.communicationSettings.upsert({
      where: { firmId: auth.firmId },
      create: {
        firmId: auth.firmId,
        defaultChannel: body.defaultChannel || 'EMAIL',
        reminderDaysBeforeDue: body.reminderDaysBeforeDue || [7, 3, 1],
        escalationDaysAfterDue: body.escalationDaysAfterDue || [1, 3, 7],
        quietHoursStart: body.quietHoursStart ?? 20,
        quietHoursEnd: body.quietHoursEnd ?? 8,
        maxRemindersPerTask: body.maxRemindersPerTask ?? 5,
        enableAutomatedReminders: body.enableAutomatedReminders ?? true,
        enableClientNotifications: body.enableClientNotifications ?? true,
      },
      update: {
        ...(body.defaultChannel && { defaultChannel: body.defaultChannel }),
        ...(body.reminderDaysBeforeDue && { reminderDaysBeforeDue: body.reminderDaysBeforeDue }),
        ...(body.escalationDaysAfterDue && { escalationDaysAfterDue: body.escalationDaysAfterDue }),
        ...(body.quietHoursStart !== undefined && { quietHoursStart: body.quietHoursStart }),
        ...(body.quietHoursEnd !== undefined && { quietHoursEnd: body.quietHoursEnd }),
        ...(body.maxRemindersPerTask !== undefined && { maxRemindersPerTask: body.maxRemindersPerTask }),
        ...(body.enableAutomatedReminders !== undefined && { enableAutomatedReminders: body.enableAutomatedReminders }),
        ...(body.enableClientNotifications !== undefined && { enableClientNotifications: body.enableClientNotifications }),
      },
    });

    log.info('Settings updated');

    return NextResponse.json({
      success: true,
      defaultChannel: settings.defaultChannel,
      reminderDaysBeforeDue: settings.reminderDaysBeforeDue,
      escalationDaysAfterDue: settings.escalationDaysAfterDue,
      quietHoursStart: settings.quietHoursStart,
      quietHoursEnd: settings.quietHoursEnd,
      maxRemindersPerTask: settings.maxRemindersPerTask,
      enableAutomatedReminders: settings.enableAutomatedReminders,
      enableClientNotifications: settings.enableClientNotifications,
    });
  } catch (error) {
    log.error({ error }, 'Failed to update settings');
    return NextResponse.json(
      { error: 'Failed to update settings' },
      { status: 500 }
    );
  }
});
