// ===========================================
// Priority List Component - Professional Style
// ===========================================
// Risk-ranked action list - the heart of the dashboard
// Shows what the CA should act on RIGHT NOW
// ===========================================

'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertTriangle,
  Clock,
  FileText,
  Calculator,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Zap,
} from 'lucide-react';
import type { PriorityItem, UrgencyLevel, RiskCategory } from '@/domain/dashboard/dashboard.types';

// ===========================================
// Types
// ===========================================

interface PriorityListProps {
  initialData?: PriorityItem[];
  limit?: number;
}

// ===========================================
// Urgency Styling - Professional Finance
// ===========================================

const urgencyStyles: Record<UrgencyLevel, { bg: string; text: string; border: string; dot: string }> = {
  CRITICAL: { bg: 'bg-red-50', text: 'text-red-700', border: 'border-l-red-500', dot: 'bg-red-500' },
  HIGH: { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-l-amber-500', dot: 'bg-amber-500' },
  MEDIUM: { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-l-blue-500', dot: 'bg-blue-500' },
  LOW: { bg: 'bg-slate-50', text: 'text-slate-600', border: 'border-l-slate-300', dot: 'bg-slate-400' },
};

const urgencyLabels: Record<UrgencyLevel, string> = {
  CRITICAL: 'Act Now',
  HIGH: 'Urgent',
  MEDIUM: 'This Week',
  LOW: 'Monitor',
};

// ===========================================
// Category Icons
// ===========================================

const categoryIcons: Record<RiskCategory, typeof AlertTriangle> = {
  COMPLIANCE_OVERDUE: AlertTriangle,
  NOTICE_DEADLINE: FileText,
  GST_FILING_DUE: Calculator,
  RECONCILIATION_GAP: AlertCircle,
  PENALTY_RISK: AlertTriangle,
  ITC_AT_RISK: Calculator,
};

// ===========================================
// Component
// ===========================================

export function PriorityList({ initialData, limit = 10 }: PriorityListProps) {
  const [priorities, setPriorities] = useState<PriorityItem[]>(initialData || []);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);
  
  useEffect(() => {
    if (!initialData) {
      fetchPriorities();
    }
  }, [initialData]);
  
  async function fetchPriorities() {
    try {
      setLoading(true);
      setError(null);
      
      const res = await fetch(`/api/dashboard/priorities?limit=${limit}`);
      const data = await res.json();
      
      if (!data.success) {
        throw new Error(data.error?.message || 'Failed to load priorities');
      }
      
      setPriorities(data.data.priorities);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }
  
  if (loading) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Zap className="h-5 w-5 text-amber-500" />
            Top Priorities
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-start gap-4 p-4 rounded-xl border bg-white">
                <Skeleton className="h-10 w-10 rounded-xl flex-shrink-0" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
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
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Zap className="h-5 w-5 text-amber-500" />
            Top Priorities
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-red-100 mb-4">
              <AlertCircle className="h-6 w-6 text-red-600" />
            </div>
            <p className="text-red-600 font-medium mb-1">Unable to load priorities</p>
            <p className="text-sm text-slate-500 mb-4">{error}</p>
            <Button variant="outline" size="sm" onClick={fetchPriorities}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Try Again
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }
  
  if (priorities.length === 0) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            All Clear
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-10">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-emerald-100 mb-4">
              <CheckCircle2 className="h-8 w-8 text-emerald-600" />
            </div>
            <p className="font-semibold text-slate-900">No urgent items</p>
            <p className="text-sm text-slate-500 mt-1">Great work staying on top of things!</p>
          </div>
        </CardContent>
      </Card>
    );
  }
  
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Zap className="h-5 w-5 text-amber-500" />
          Top Priorities
          <span className="ml-2 px-2 py-0.5 text-xs font-medium rounded-full bg-slate-100 text-slate-600">
            {priorities.length}
          </span>
        </CardTitle>
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={fetchPriorities}
          className="text-slate-500 hover:text-slate-700"
        >
          <RefreshCw className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {priorities.map((item, index) => {
            const Icon = categoryIcons[item.category] || AlertTriangle;
            const style = urgencyStyles[item.urgency];
            
            return (
              <Link
                key={item.id}
                href={item.link}
                className={`group block p-4 rounded-xl border-l-4 bg-white border border-slate-200 shadow-card 
                           hover:shadow-card-hover hover:border-primary/20 transition-all duration-200 
                           ${style.border}`}
                style={{ animationDelay: `${index * 50}ms` }}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-4 flex-1 min-w-0">
                    <div className={`p-2.5 rounded-xl ${style.bg} flex-shrink-0`}>
                      <Icon className={`h-5 w-5 ${style.text}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-semibold text-slate-900 truncate">{item.clientName}</span>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-full ${style.bg} ${style.text}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${style.dot} mr-1.5`} />
                          {urgencyLabels[item.urgency]}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-slate-700 truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-1">
                        {item.message}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-slate-500 flex-shrink-0">
                    {item.dueDate && (
                      <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-50">
                        <Clock className="h-3.5 w-3.5" />
                        <span className="text-xs font-medium">
                          {new Date(item.dueDate).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          })}
                        </span>
                      </div>
                    )}
                    <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-primary group-hover:translate-x-1 transition-all" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
        
        {priorities.length >= limit && (
          <div className="mt-4 pt-4 border-t border-slate-100 text-center">
            <Link href="/dashboard/compliance">
              <Button variant="outline" size="sm" className="hover:bg-slate-50">
                View All Tasks
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
