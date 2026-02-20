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
  TrendingUp,
  TrendingDown,
  Plus,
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
              <AlertCircle className="h-5 w-5 text-amber-500" />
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
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            {greeting}, {session.user.name?.split(' ')[0] || 'there'}
          </h1>
          <p className="text-slate-500 mt-1">
            Here&apos;s what needs your attention today
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/dashboard/clients/new">
            <Button className="shadow-md">
              <Plus className="mr-2 h-4 w-4" />
              Add Client
            </Button>
          </Link>
        </div>
      </div>

      {/* Summary Stats - Quick Glance */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
        {/* Overdue Card */}
        <Card className={`relative overflow-hidden border-l-4 ${summary?.overdueTasks ? 'border-l-red-500 bg-gradient-to-br from-red-50 to-white' : 'border-l-slate-300'}`}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-600">Overdue</CardTitle>
            <div className={`p-2 rounded-lg ${summary?.overdueTasks ? 'bg-red-100' : 'bg-slate-100'}`}>
              <AlertTriangle className={`h-4 w-4 ${summary?.overdueTasks ? 'text-red-600' : 'text-slate-500'}`} />
            </div>
          </CardHeader>
          <CardContent>
            <div className={`text-3xl font-bold ${summary?.overdueTasks ? 'text-red-600' : 'text-slate-900'}`}>
              {summary?.overdueTasks ?? '-'}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {summary?.overdueTasks ? 'Requires immediate action' : 'All caught up!'}
            </p>
          </CardContent>
        </Card>

        {/* Notices Card */}
        <Card className={`relative overflow-hidden border-l-4 ${summary?.pendingNotices ? 'border-l-purple-500' : 'border-l-slate-300'}`}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-600">Notices</CardTitle>
            <div className={`p-2 rounded-lg ${summary?.pendingNotices ? 'bg-purple-100' : 'bg-slate-100'}`}>
              <FileText className={`h-4 w-4 ${summary?.pendingNotices ? 'text-purple-600' : 'text-slate-500'}`} />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-slate-900">{summary?.pendingNotices ?? '-'}</div>
            <p className="text-xs text-slate-500 mt-1">
              Requiring attention
            </p>
          </CardContent>
        </Card>

        {/* Due This Week Card */}
        <Card className={`relative overflow-hidden border-l-4 ${summary?.upcomingDeadlines ? 'border-l-amber-500' : 'border-l-slate-300'}`}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-600">Due This Week</CardTitle>
            <div className={`p-2 rounded-lg ${summary?.upcomingDeadlines ? 'bg-amber-100' : 'bg-slate-100'}`}>
              <Clock className={`h-4 w-4 ${summary?.upcomingDeadlines ? 'text-amber-600' : 'text-slate-500'}`} />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-slate-900">{summary?.upcomingDeadlines ?? '-'}</div>
            <p className="text-xs text-slate-500 mt-1">
              Tasks approaching
            </p>
          </CardContent>
        </Card>

        {/* ITC at Risk Card */}
        <Card className={`relative overflow-hidden border-l-4 ${summary?.reconciliationGaps ? 'border-l-emerald-500' : 'border-l-slate-300'}`}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-600">ITC at Risk</CardTitle>
            <div className={`p-2 rounded-lg ${summary?.reconciliationGaps ? 'bg-emerald-100' : 'bg-slate-100'}`}>
              <Calculator className={`h-4 w-4 ${summary?.reconciliationGaps ? 'text-emerald-600' : 'text-slate-500'}`} />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-slate-900">
              {summary?.totalITCAtRisk 
                ? `₹${formatAmount(summary.totalITCAtRisk)}`
                : '₹0'
              }
            </div>
            <p className="text-xs text-slate-500 mt-1">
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
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold text-slate-900">Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              <Link href="/dashboard/clients/new">
                <Button variant="outline" size="sm" className="w-full justify-start h-10 hover:bg-slate-50 hover:border-primary/30 transition-all">
                  <Users className="mr-3 h-4 w-4 text-slate-500" />
                  <span className="font-medium">Add Client</span>
                </Button>
              </Link>
              <Link href="/dashboard/gst-reconciliation/new">
                <Button variant="outline" size="sm" className="w-full justify-start h-10 hover:bg-slate-50 hover:border-primary/30 transition-all">
                  <Calculator className="mr-3 h-4 w-4 text-slate-500" />
                  <span className="font-medium">Start Reconciliation</span>
                </Button>
              </Link>
              <Link href="/dashboard/notices">
                <Button variant="outline" size="sm" className="w-full justify-start h-10 hover:bg-slate-50 hover:border-primary/30 transition-all">
                  <FileText className="mr-3 h-4 w-4 text-slate-500" />
                  <span className="font-medium">Upload Notice</span>
                </Button>
              </Link>
              <Link href="/dashboard/compliance">
                <Button variant="outline" size="sm" className="w-full justify-start h-10 hover:bg-slate-50 hover:border-primary/30 transition-all">
                  <CheckCircle className="mr-3 h-4 w-4 text-slate-500" />
                  <span className="font-medium">View All Tasks</span>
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
