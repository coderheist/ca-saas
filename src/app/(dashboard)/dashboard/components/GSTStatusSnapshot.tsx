// ===========================================
// GST Status Snapshot Component
// ===========================================
// Shows GST filing completeness at a glance
// Quick check before month-end
// ===========================================

'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Calculator, Clock, ArrowRight, RefreshCw, CheckCircle2, AlertCircle, ArrowUpRight, Inbox } from 'lucide-react';
import type { GSTFilingStatus } from '@/domain/dashboard/dashboard.types';

// ===========================================
// Types
// ===========================================

interface GSTStatusSnapshotProps {
  initialData?: GSTFilingStatus[];
  limit?: number;
}

// ===========================================
// Status Styling
// ===========================================

const statusStyles: Record<string, { bg: string; text: string; label: string; border: string }> = {
  DRAFT: { bg: 'bg-slate-100', text: 'text-slate-700', label: 'Draft', border: 'border-slate-200' },
  PREPARED: { bg: 'bg-blue-50', text: 'text-blue-700', label: 'Ready', border: 'border-blue-200' },
  FILED: { bg: 'bg-emerald-50', text: 'text-emerald-700', label: 'Filed', border: 'border-emerald-200' },
};

// ===========================================
// Component
// ===========================================

export function GSTStatusSnapshot({ initialData, limit = 5 }: GSTStatusSnapshotProps) {
  const [returns, setReturns] = useState<GSTFilingStatus[]>(initialData || []);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);
  
  useEffect(() => {
    if (!initialData) {
      fetchReturns();
    }
  }, [initialData]);
  
  async function fetchReturns() {
    try {
      setLoading(true);
      setError(null);
      
      // Use the priorities API and filter for GST filings
      const res = await fetch(`/api/dashboard/priorities?category=GST_FILING_DUE&limit=${limit}`);
      const data = await res.json();
      
      if (!data.success) {
        throw new Error(data.error?.message || 'Failed to load GST returns');
      }
      
      // Transform to GST filing status format
      const filingStatuses: GSTFilingStatus[] = data.data.priorities.map((p: any) => ({
        clientId: p.clientId,
        clientName: p.clientName,
        gstin: '',
        period: p.title.split(' - ')[1] || '',
        returnType: p.title.split(' - ')[0] || 'GSTR-3B',
        status: 'DRAFT' as const,
        dueDate: p.dueDate ? new Date(p.dueDate) : new Date(),
        daysUntilDue: p.daysUntilDue || 0,
        link: p.link,
      }));
      
      setReturns(filingStatuses);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }
  
  if (loading) {
    return (
      <Card className="overflow-hidden">
        <CardHeader className="pb-3 border-b bg-gradient-to-r from-blue-50/50 to-slate-50/50">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-blue-100">
              <Calculator className="h-4 w-4 text-blue-600" />
            </div>
            GST Filing Status
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="p-3 rounded-xl border bg-slate-50/50">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-4 w-28" />
                      <Skeleton className="h-5 w-14 rounded-full" />
                    </div>
                    <Skeleton className="h-3 w-24" />
                  </div>
                  <Skeleton className="h-4 w-16" />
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
        <CardHeader className="pb-3 border-b bg-gradient-to-r from-blue-50/50 to-slate-50/50">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-blue-100">
              <Calculator className="h-4 w-4 text-blue-600" />
            </div>
            GST Filing Status
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="text-center py-8">
            <div className="mx-auto w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mb-3">
              <AlertCircle className="h-6 w-6 text-red-500" />
            </div>
            <p className="text-red-600 font-medium text-sm mb-1">Failed to load GST returns</p>
            <p className="text-slate-500 text-xs mb-4">{error}</p>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={fetchReturns}
              className="hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200"
            >
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
              Try again
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }
  
  if (returns.length === 0) {
    return (
      <Card className="overflow-hidden border-emerald-200">
        <CardHeader className="pb-3 border-b bg-gradient-to-r from-emerald-50 to-emerald-25">
          <CardTitle className="text-base font-semibold flex items-center gap-2 text-emerald-700">
            <div className="p-1.5 rounded-lg bg-emerald-100">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            GST Filings Up to Date
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="text-center py-4">
            <p className="text-sm text-emerald-600 font-medium">All GST returns are filed!</p>
            <p className="text-xs text-emerald-500 mt-1">Great job staying on top of compliance</p>
          </div>
        </CardContent>
      </Card>
    );
  }
  
  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3 border-b bg-gradient-to-r from-blue-50/50 to-slate-50/50 flex flex-row items-center justify-between">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-blue-100">
            <Calculator className="h-4 w-4 text-blue-600" />
          </div>
          Pending GST Returns
          <span className="ml-1 px-2 py-0.5 text-xs font-medium bg-blue-100 text-blue-700 rounded-full">
            {returns.length}
          </span>
        </CardTitle>
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={fetchReturns}
          className="h-8 w-8 p-0 hover:bg-blue-100 hover:text-blue-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </Button>
      </CardHeader>
      <CardContent className="pt-4">
        <div className="space-y-2">
          {returns.map((ret, idx) => {
            const style = statusStyles[ret.status] || statusStyles.DRAFT;
            const isUrgent = ret.daysUntilDue <= 3;
            
            return (
              <Link
                key={`${ret.clientId}-${ret.returnType}-${idx}`}
                href={ret.link}
                className={`group flex items-center justify-between gap-3 p-3 rounded-xl border transition-all duration-200 hover:shadow-md hover:scale-[1.01] ${
                  isUrgent 
                    ? 'border-orange-200 bg-gradient-to-r from-orange-50/80 to-white' 
                    : `${style.border} bg-gradient-to-r from-slate-50/50 to-white`
                }`}
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-medium text-sm text-slate-800 truncate">
                      {ret.clientName}
                    </span>
                    <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${style.bg} ${style.text}`}>
                      {style.label}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {ret.returnType} • {ret.period}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className={`flex items-center gap-1 text-xs font-medium ${
                    isUrgent ? 'text-orange-600' : 'text-slate-500'
                  }`}>
                    <Clock className="h-3 w-3" />
                    {ret.daysUntilDue <= 0 ? 'Due today' : `${ret.daysUntilDue}d left`}
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              </Link>
            );
          })}
        </div>
        
        <Link href="/dashboard/gst-returns">
          <Button 
            variant="ghost" 
            size="sm" 
            className="w-full mt-4 text-blue-600 hover:text-blue-700 hover:bg-blue-50 font-medium"
          >
            View all GST returns
            <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}
