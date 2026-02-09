// ===========================================
// CA Dashboard - Risk Prioritization
// ===========================================
// The Daily Operating System for CAs
// "What should the CA act on RIGHT NOW?"
// ===========================================

import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import {
  Users,
  AlertTriangle,
  Clock,
  FileText,
  Calculator,
  CheckCircle,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';
import { getDashboardService, canAccessDashboard } from '@/domain/dashboard';
import { isDashboardEnabled, getDashboardMaintenanceMessage } from '@/infrastructure/feature-flags/dashboard.flag';
import type { FirmRole } from '@/domain/identity/identity.types';
import {
  PriorityList,
  OverdueTasks,
  NoticesPanel,
  GSTStatusSnapshot,
  StaffLoad,
} from './components';

// ===========================================
// Server-side data fetching
// ===========================================

async function getDashboardSummary(firmId: string, userId: string, role: FirmRole) {
  try {
    const service = getDashboardService();
    return await service.getSummary({ userId, firmId, role });
  } catch (error) {
    console.error('Failed to load dashboard summary:', error);
    return null;
  }
}

// ===========================================
// Page Component
// ===========================================

export default async function DashboardPage() {
  const session = await auth();
  
  // Auth check
  if (!session?.user?.firmId) {
    redirect('/onboarding');
  }
  
  const role = (session.user.firmRole || 'CA_STAFF') as FirmRole;
  
  // Access check
  if (!canAccessDashboard(role)) {
    redirect('/client-portal'); // Business clients go to client portal
  }
  
  // Feature flag check
  if (!isDashboardEnabled()) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-yellow-500" />
              Dashboard Unavailable
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground">{getDashboardMaintenanceMessage()}</p>
          </CardContent>
        </Card>
      </div>
    );
  }
  
  // Fetch summary data
  const summary = await getDashboardSummary(
    session.user.firmId,
    session.user.id!,
    role
  );
  
  const isOwner = role === 'CA_OWNER';
  const greeting = getGreeting();

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          {greeting}, {session.user.name?.split(' ')[0] || 'there'}
        </h1>
        <p className="text-muted-foreground">
          Here's what needs your attention today
        </p>
      </div>

      {/* Summary Stats - Quick Glance */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        <Card className={summary?.overdueTasks ? 'border-red-200 bg-red-50/50' : ''}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Overdue</CardTitle>
            <AlertTriangle className={`h-4 w-4 ${summary?.overdueTasks ? 'text-red-500' : 'text-muted-foreground'}`} />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${summary?.overdueTasks ? 'text-red-600' : ''}`}>
              {summary?.overdueTasks ?? '-'}
            </div>
            <p className="text-xs text-muted-foreground">
              {summary?.overdueTasks ? 'Requires immediate action' : 'All caught up!'}
            </p>
          </CardContent>
        </Card>

        <Card className={summary?.pendingNotices ? 'border-purple-200' : ''}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Notices</CardTitle>
            <FileText className="h-4 w-4 text-purple-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary?.pendingNotices ?? '-'}</div>
            <p className="text-xs text-muted-foreground">
              Requiring attention
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Due This Week</CardTitle>
            <Clock className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary?.upcomingDeadlines ?? '-'}</div>
            <p className="text-xs text-muted-foreground">
              Tasks approaching
            </p>
          </CardContent>
        </Card>

        <Card className={summary?.reconciliationGaps ? 'border-amber-200' : ''}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">ITC at Risk</CardTitle>
            <Calculator className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {summary?.totalITCAtRisk 
                ? `₹${formatAmount(summary.totalITCAtRisk)}`
                : '₹0'
              }
            </div>
            <p className="text-xs text-muted-foreground">
              {summary?.reconciliationGaps 
                ? `${summary.reconciliationGaps} gaps found`
                : 'No gaps'
              }
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content - Priority-based Layout */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left Column - Top Priorities (Main Focus) */}
        <div className="lg:col-span-2 space-y-6">
          {/* Priority List - The Heart of the Dashboard */}
          <PriorityList limit={10} />
          
          {/* GST Filing Status */}
          <GSTStatusSnapshot limit={5} />
        </div>

        {/* Right Column - Secondary Information */}
        <div className="space-y-6">
          {/* Overdue Tasks - Always Visible if Any */}
          <OverdueTasks limit={5} />
          
          {/* Notices Panel */}
          <NoticesPanel limit={5} />
          
          {/* Staff Workload - Owner Only */}
          <StaffLoad isOwner={isOwner} />
          
          {/* Quick Actions */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              <Link href="/dashboard/clients/new">
                <Button variant="outline" size="sm" className="w-full justify-start">
                  <Users className="mr-2 h-3 w-3" />
                  Add Client
                </Button>
              </Link>
              <Link href="/dashboard/gst-reconciliation/new">
                <Button variant="outline" size="sm" className="w-full justify-start">
                  <Calculator className="mr-2 h-3 w-3" />
                  Start Reconciliation
                </Button>
              </Link>
              <Link href="/dashboard/notices">
                <Button variant="outline" size="sm" className="w-full justify-start">
                  <FileText className="mr-2 h-3 w-3" />
                  Upload Notice
                </Button>
              </Link>
              <Link href="/dashboard/compliance">
                <Button variant="outline" size="sm" className="w-full justify-start">
                  <CheckCircle className="mr-2 h-3 w-3" />
                  View All Tasks
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

// ===========================================
// Helper Functions
// ===========================================

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatAmount(amount: number): string {
  if (amount >= 10000000) {
    return `${(amount / 10000000).toFixed(1)}Cr`;
  }
  if (amount >= 100000) {
    return `${(amount / 100000).toFixed(1)}L`;
  }
  if (amount >= 1000) {
    return `${(amount / 1000).toFixed(1)}K`;
  }
  return amount.toFixed(0);
}
