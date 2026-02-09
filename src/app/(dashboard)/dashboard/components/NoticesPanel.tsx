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
import { FileText, Clock, ArrowRight, RefreshCw, AlertCircle } from 'lucide-react';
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

const riskStyles: Record<string, { bg: string; text: string }> = {
  CRITICAL: { bg: 'bg-red-100', text: 'text-red-700' },
  HIGH: { bg: 'bg-orange-100', text: 'text-orange-700' },
  MEDIUM: { bg: 'bg-yellow-100', text: 'text-yellow-700' },
  LOW: { bg: 'bg-gray-100', text: 'text-gray-700' },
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
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="h-4 w-4 text-purple-600" />
            Notices Requiring Action
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="animate-pulse h-14 bg-gray-100 rounded" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }
  
  if (error) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="h-4 w-4 text-purple-600" />
            Notices Requiring Action
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-4">
            <p className="text-red-600 text-sm mb-2">{error}</p>
            <Button variant="outline" size="sm" onClick={fetchNotices}>
              <RefreshCw className="h-3 w-3 mr-1" />
              Retry
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }
  
  if (notices.length === 0) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="h-4 w-4 text-purple-600" />
            Notices Requiring Action
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground py-4 text-center">
            No notices requiring immediate action
          </p>
        </CardContent>
      </Card>
    );
  }
  
  return (
    <Card>
      <CardHeader className="pb-2 flex flex-row items-center justify-between">
        <CardTitle className="text-base flex items-center gap-2">
          <FileText className="h-4 w-4 text-purple-600" />
          Notices Requiring Action
          <span className="ml-1 px-1.5 py-0.5 text-xs bg-purple-100 text-purple-700 rounded-full">
            {notices.length}
          </span>
        </CardTitle>
        <Button variant="ghost" size="sm" onClick={fetchNotices}>
          <RefreshCw className="h-3 w-3" />
        </Button>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {notices.map((notice) => {
            const risk = riskStyles[notice.riskLevel] || riskStyles.MEDIUM;
            
            return (
              <Link
                key={notice.id}
                href={notice.link}
                className="block p-2 rounded border hover:bg-gray-50 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-sm truncate">
                        {notice.clientName}
                      </span>
                      <span className={`px-1.5 py-0.5 text-xs rounded ${risk.bg} ${risk.text}`}>
                        {notice.riskLevel}
                      </span>
                      <span className="px-1.5 py-0.5 text-xs bg-gray-100 text-gray-600 rounded">
                        {departmentLabels[notice.department] || notice.department}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground truncate mt-0.5">
                      {notice.title}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 text-xs whitespace-nowrap">
                    {notice.daysUntilDue !== null && (
                      <div className={`flex items-center gap-1 ${
                        notice.daysUntilDue <= 3 ? 'text-red-600' : 'text-muted-foreground'
                      }`}>
                        <Clock className="h-3 w-3" />
                        {notice.daysUntilDue <= 0
                          ? 'Due today'
                          : `${notice.daysUntilDue}d`}
                      </div>
                    )}
                    <ArrowRight className="h-3 w-3 text-muted-foreground" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
        
        <Link href="/dashboard/notices">
          <Button variant="link" size="sm" className="w-full mt-2 text-purple-600">
            View all notices
            <ArrowRight className="h-3 w-3 ml-1" />
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}
