// ===========================================
// Notices Panel Component
// ===========================================
// Shows notices requiring attention
// Notices have legal deadlines - high priority
// ===========================================

'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { FileText, Clock, ArrowRight, RefreshCw, AlertCircle, Inbox, ArrowUpRight } from 'lucide-react';
import type { NoticeAlert } from '@/domain/dashboard/dashboard.types';

// ===========================================
// Types
// ===========================================

interface NoticesPanelProps {
  initialData?: NoticeAlert[];
  limit?: number;
}

// ===========================================
// Risk Level Styling
// ===========================================

const riskStyles: Record<string, { bg: string; text: string; border: string; gradient: string }> = {
  CRITICAL: { 
    bg: 'bg-red-50', 
    text: 'text-red-700', 
    border: 'border-red-200',
    gradient: 'from-red-50/80 to-white'
  },
  HIGH: { 
    bg: 'bg-orange-50', 
    text: 'text-orange-700', 
    border: 'border-orange-200',
    gradient: 'from-orange-50/80 to-white'
  },
  MEDIUM: { 
    bg: 'bg-yellow-50', 
    text: 'text-yellow-700', 
    border: 'border-yellow-200',
    gradient: 'from-yellow-50/80 to-white'
  },
  LOW: { 
    bg: 'bg-slate-50', 
    text: 'text-slate-700', 
    border: 'border-slate-200',
    gradient: 'from-slate-50/80 to-white'
  },
};

const departmentLabels: Record<string, string> = {
  INCOME_TAX: 'Income Tax',
  GST: 'GST',
  ROC: 'ROC',
  CUSTOMS: 'Customs',
  FEMA: 'FEMA',
  OTHER: 'Other',
};

// ===========================================
// Component
// ===========================================

export function NoticesPanel({ initialData, limit = 5 }: NoticesPanelProps) {
  const [notices, setNotices] = useState<NoticeAlert[]>(initialData || []);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);
  
  useEffect(() => {
    if (!initialData) {
      fetchNotices();
    }
  }, [initialData]);
  
  async function fetchNotices() {
    try {
      setLoading(true);
      setError(null);
      
      // Use the priorities API and filter for notices
      const res = await fetch(`/api/dashboard/priorities?category=NOTICE_DEADLINE&limit=${limit}`);
      const data = await res.json();
      
      if (!data.success) {
        throw new Error(data.error?.message || 'Failed to load notices');
      }
      
      // Transform to notice alerts format
      const noticeAlerts: NoticeAlert[] = data.data.priorities.map((p: any) => ({
        id: p.sourceId,
        clientId: p.clientId,
        clientName: p.clientName,
        noticeType: 'Notice',
        department: 'GST', // Default, should come from API
        title: p.title,
        dueDate: p.dueDate ? new Date(p.dueDate) : null,
        daysUntilDue: p.daysUntilDue,
        riskLevel: p.urgency === 'CRITICAL' ? 'CRITICAL' : p.urgency === 'HIGH' ? 'HIGH' : 'MEDIUM',
        status: 'ACTION_REQUIRED',
        link: p.link,
      }));
      
      setNotices(noticeAlerts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }
  
  if (loading) {
    return (
      <Card className="overflow-hidden">
        <CardHeader className="pb-3 border-b bg-gradient-to-r from-purple-50/50 to-slate-50/50">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-purple-100">
              <FileText className="h-4 w-4 text-purple-600" />
            </div>
            Notices Requiring Action
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="p-3 rounded-xl border bg-slate-50/50">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-4 w-24" />
                      <Skeleton className="h-5 w-16 rounded-full" />
                      <Skeleton className="h-5 w-12 rounded-full" />
                    </div>
                    <Skeleton className="h-3 w-3/4" />
                  </div>
                  <Skeleton className="h-4 w-12" />
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }
  
  if (error) {
    return (
      <Card className="overflow-hidden">
        <CardHeader className="pb-3 border-b bg-gradient-to-r from-purple-50/50 to-slate-50/50">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-purple-100">
              <FileText className="h-4 w-4 text-purple-600" />
            </div>
            Notices Requiring Action
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="text-center py-8">
            <div className="mx-auto w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mb-3">
              <AlertCircle className="h-6 w-6 text-red-500" />
            </div>
            <p className="text-red-600 font-medium text-sm mb-1">Failed to load notices</p>
            <p className="text-slate-500 text-xs mb-4">{error}</p>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={fetchNotices}
              className="hover:bg-purple-50 hover:text-purple-700 hover:border-purple-200"
            >
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
              Try again
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }
  
  if (notices.length === 0) {
    return (
      <Card className="overflow-hidden">
        <CardHeader className="pb-3 border-b bg-gradient-to-r from-purple-50/50 to-slate-50/50">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-purple-100">
              <FileText className="h-4 w-4 text-purple-600" />
            </div>
            Notices Requiring Action
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="text-center py-8">
            <div className="mx-auto w-12 h-12 rounded-full bg-emerald-50 flex items-center justify-center mb-3">
              <Inbox className="h-6 w-6 text-emerald-500" />
            </div>
            <p className="font-medium text-slate-700 text-sm mb-1">All clear!</p>
            <p className="text-slate-500 text-xs">No notices requiring immediate action</p>
          </div>
        </CardContent>
      </Card>
    );
  }
  
  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3 border-b bg-gradient-to-r from-purple-50/50 to-slate-50/50 flex flex-row items-center justify-between">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-purple-100">
            <FileText className="h-4 w-4 text-purple-600" />
          </div>
          Notices Requiring Action
          <span className="ml-1 px-2 py-0.5 text-xs font-medium bg-purple-100 text-purple-700 rounded-full">
            {notices.length}
          </span>
        </CardTitle>
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={fetchNotices}
          className="h-8 w-8 p-0 hover:bg-purple-100 hover:text-purple-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </Button>
      </CardHeader>
      <CardContent className="pt-4">
        <div className="space-y-2">
          {notices.map((notice) => {
            const risk = riskStyles[notice.riskLevel] || riskStyles.MEDIUM;
            
            return (
              <Link
                key={notice.id}
                href={notice.link}
                className={`group flex items-start justify-between gap-3 p-3 rounded-xl border ${risk.border} bg-gradient-to-r ${risk.gradient} hover:shadow-md hover:scale-[1.01] transition-all duration-200`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="font-medium text-sm text-slate-800 truncate">
                      {notice.clientName}
                    </span>
                    <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${risk.bg} ${risk.text}`}>
                      {notice.riskLevel}
                    </span>
                    <span className="px-2 py-0.5 text-xs font-medium bg-slate-100 text-slate-600 rounded-full">
                      {departmentLabels[notice.department] || notice.department}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 truncate">
                    {notice.title}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {notice.daysUntilDue !== null && (
                    <div className={`flex items-center gap-1 text-xs font-medium ${
                      notice.daysUntilDue <= 3 ? 'text-red-600' : 'text-slate-500'
                    }`}>
                      <Clock className="h-3 w-3" />
                      {notice.daysUntilDue <= 0
                        ? 'Due today'
                        : `${notice.daysUntilDue}d`}
                    </div>
                  )}
                  <ArrowUpRight className="h-4 w-4 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </Link>
            );
          })}
        </div>
        
        <Link href="/dashboard/notices">
          <Button 
            variant="ghost" 
            size="sm" 
            className="w-full mt-4 text-purple-600 hover:text-purple-700 hover:bg-purple-50 font-medium"
          >
            View all notices
            <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}
