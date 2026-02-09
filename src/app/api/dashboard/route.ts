// ===========================================
// Dashboard API Routes
// ===========================================

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { withAuth } from '@/lib/auth-middleware';
import { getComplianceStats } from '@/services/compliance-calendar.service';
import { getUsageStats } from '@/services/subscription.service';
import { addDays, startOfMonth, endOfMonth } from 'date-fns';
import type { DashboardStats, DashboardTask, DashboardAlert } from '@/types';

// GET /api/dashboard - Get dashboard data
export const GET = withAuth(async (request, { auth }) => {
  try {
    const today = new Date();
    const sevenDaysFromNow = addDays(today, 7);
    const monthStart = startOfMonth(today);
    const monthEnd = endOfMonth(today);

    // Fetch all data in parallel
    const [
      clientStats,
      complianceStats,
      upcomingTasks,
      overdueTasks,
      recentNotices,
      usageStats,
    ] = await Promise.all([
      // Client statistics
      prisma.client.groupBy({
        by: ['status'],
        where: { firmId: auth.firmId },
        _count: true,
      }),

      // Compliance statistics for current month
      getComplianceStats(auth.firmId, monthStart, monthEnd),

      // Upcoming tasks (next 7 days)
      prisma.complianceTask.findMany({
        where: {
          firmId: auth.firmId,
          status: { in: ['PENDING', 'IN_PROGRESS'] },
          dueDate: {
            gte: today,
            lte: sevenDaysFromNow,
          },
        },
        include: {
          client: {
            select: { id: true, businessName: true },
          },
        },
        orderBy: { dueDate: 'asc' },
        take: 10,
      }),

      // Overdue tasks
      prisma.complianceTask.findMany({
        where: {
          firmId: auth.firmId,
          status: { in: ['PENDING', 'IN_PROGRESS'] },
          dueDate: { lt: today },
        },
        include: {
          client: {
            select: { id: true, businessName: true },
          },
        },
        orderBy: { dueDate: 'asc' },
        take: 10,
      }),

      // Recent high-risk notices (based on latest analysis)
      prisma.notice.findMany({
        where: {
          firmId: auth.firmId,
          status: { in: ['RECEIVED', 'UNDER_REVIEW', 'ACTION_REQUIRED'] },
          analyses: {
            some: {
              riskLevel: { in: ['HIGH', 'CRITICAL'] },
            },
          },
        },
        include: {
          client: {
            select: { id: true, businessName: true },
          },
          analyses: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { riskLevel: true, summary: true },
          },
        },
        orderBy: { receivedDate: 'desc' },
        take: 5,
      }),

      // Usage statistics
      getUsageStats(auth.firmId),
    ]);

    // Calculate client counts
    const totalClients = clientStats.reduce((sum, s) => sum + s._count, 0);
    const activeClients =
      clientStats.find((s) => s.status === 'ACTIVE')?._count || 0;

    // Build dashboard stats
    const stats: DashboardStats = {
      totalClients,
      activeClients,
      pendingTasks: complianceStats.pending + complianceStats.inProgress,
      overdueTasks: complianceStats.overdue,
      upcomingDueDates: complianceStats.dueSoon,
      monthlyCompletionRate: complianceStats.completionRate,
    };

    // Transform upcoming tasks
    const formattedUpcomingTasks: DashboardTask[] = upcomingTasks.map((task) => ({
      id: task.id,
      title: task.title,
      clientName: task.client.businessName,
      clientId: task.client.id,
      dueDate: task.dueDate,
      status: task.status,
      priority: task.priority,
      taskType: task.taskType,
      daysUntilDue: Math.ceil(
        (task.dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
      ),
    }));

    // Transform overdue tasks
    const formattedOverdueTasks: DashboardTask[] = overdueTasks.map((task) => ({
      id: task.id,
      title: task.title,
      clientName: task.client.businessName,
      clientId: task.client.id,
      dueDate: task.dueDate,
      status: task.status,
      priority: task.priority,
      taskType: task.taskType,
      daysUntilDue: Math.ceil(
        (task.dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
      ),
    }));

    // Build alerts (prioritized by severity)
    const alerts: DashboardAlert[] = [];

    // Add overdue task alerts
    overdueTasks.forEach((task) => {
      alerts.push({
        id: `overdue-${task.id}`,
        type: 'overdue',
        title: `Overdue: ${task.title}`,
        description: `Task for ${task.client.businessName} was due on ${task.dueDate.toLocaleDateString()}`,
        clientId: task.client.id,
        clientName: task.client.businessName,
        actionUrl: `/compliance/tasks/${task.id}`,
        severity: 'high',
        createdAt: task.dueDate,
      });
    });

    // Add high-risk notice alerts
    recentNotices.forEach((notice) => {
      const riskLevel = notice.analyses[0]?.riskLevel || 'HIGH';
      const summary = notice.analyses[0]?.summary;
      alerts.push({
        id: `notice-${notice.id}`,
        type: 'notice',
        title: `${riskLevel} Risk Notice: ${notice.title}`,
        description: summary ? summary.substring(0, 100) + '...' : 'Notice requires attention',
        clientId: notice.client.id,
        clientName: notice.client.businessName,
        actionUrl: `/notices/${notice.id}`,
        severity: riskLevel === 'CRITICAL' ? 'critical' : 'high',
        createdAt: notice.receivedDate,
      });
    });

    // Sort alerts by severity
    const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    alerts.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

    return NextResponse.json({
      success: true,
      data: {
        stats,
        upcomingTasks: formattedUpcomingTasks,
        overdueTasks: formattedOverdueTasks,
        alerts: alerts.slice(0, 10),
        usage: usageStats,
        complianceStats,
      },
    });
  } catch (error) {
    console.error('Error fetching dashboard data:', error);
    return NextResponse.json(
      {
        success: false,
        error: { code: 'FETCH_ERROR', message: 'Failed to fetch dashboard data' },
      },
      { status: 500 }
    );
  }
});
