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
import { Calculator, Clock, ArrowRight, RefreshCw, CheckCircle2 } from 'lucide-react';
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

const statusStyles: Record<string, { bg: string; text: string; label: string }> = {
  DRAFT: { bg: 'bg-gray-100', text: 'text-gray-700', label: 'Draft' },
  PREPARED: { bg: 'bg-blue-100', text: 'text-blue-700', label: 'Ready' },
  FILED: { bg: 'bg-green-100', text: 'text-green-700', label: 'Filed' },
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
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Calculator className="h-4 w-4 text-blue-600" />
            GST Filing Status
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="animate-pulse h-12 bg-gray-100 rounded" />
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
            <Calculator className="h-4 w-4 text-blue-600" />
            GST Filing Status
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-4">
            <p className="text-red-600 text-sm mb-2">{error}</p>
            <Button variant="outline" size="sm" onClick={fetchReturns}>
              <RefreshCw className="h-3 w-3 mr-1" />
              Retry
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }
  
  if (returns.length === 0) {
    return (
      <Card className="border-green-200 bg-green-50">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2 text-green-700">
            <CheckCircle2 className="h-4 w-4" />
            GST Filings Up to Date
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-green-600">All GST returns are filed!</p>
        </CardContent>
      </Card>
    );
  }
  
  return (
    <Card>
      <CardHeader className="pb-2 flex flex-row items-center justify-between">
        <CardTitle className="text-base flex items-center gap-2">
          <Calculator className="h-4 w-4 text-blue-600" />
          Pending GST Returns
          <span className="ml-1 px-1.5 py-0.5 text-xs bg-blue-100 text-blue-700 rounded-full">
            {returns.length}
          </span>
        </CardTitle>
        <Button variant="ghost" size="sm" onClick={fetchReturns}>
          <RefreshCw className="h-3 w-3" />
        </Button>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {returns.map((ret, idx) => {
            const style = statusStyles[ret.status] || statusStyles.DRAFT;
            const isUrgent = ret.daysUntilDue <= 3;
            
            return (
              <Link
                key={`${ret.clientId}-${ret.returnType}-${idx}`}
                href={ret.link}
                className={`block p-2 rounded border transition-colors hover:bg-gray-50 ${
                  isUrgent ? 'border-orange-200' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm truncate">
                        {ret.clientName}
                      </span>
                      <span className={`px-1.5 py-0.5 text-xs rounded ${style.bg} ${style.text}`}>
                        {style.label}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {ret.returnType} • {ret.period}
                    </p>
                  </div>
                  <div className={`flex items-center gap-1 text-xs ${
                    isUrgent ? 'text-orange-600 font-medium' : 'text-muted-foreground'
                  }`}>
                    <Clock className="h-3 w-3" />
                    {ret.daysUntilDue <= 0 ? 'Due today' : `${ret.daysUntilDue}d left`}
                    <ArrowRight className="h-3 w-3 ml-1" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
        
        <Link href="/dashboard/gst-returns">
          <Button variant="link" size="sm" className="w-full mt-2 text-blue-600">
            View all GST returns
            <ArrowRight className="h-3 w-3 ml-1" />
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}
