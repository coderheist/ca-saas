// ===========================================
// Priority List Component
// ===========================================
// Risk-ranked action list - the heart of the dashboard
// Shows what the CA should act on RIGHT NOW
// ===========================================

'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  AlertTriangle,
  Clock,
  FileText,
  Calculator,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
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
// Urgency Styling
// ===========================================

const urgencyStyles: Record<UrgencyLevel, { bg: string; text: string; border: string }> = {
  CRITICAL: { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200' },
  HIGH: { bg: 'bg-orange-50', text: 'text-orange-700', border: 'border-orange-200' },
  MEDIUM: { bg: 'bg-yellow-50', text: 'text-yellow-700', border: 'border-yellow-200' },
  LOW: { bg: 'bg-gray-50', text: 'text-gray-700', border: 'border-gray-200' },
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
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-orange-500" />
            Top Priorities
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="animate-pulse">
                <div className="h-16 bg-gray-100 rounded-lg" />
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
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-orange-500" />
            Top Priorities
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-6">
            <p className="text-red-600 mb-2">{error}</p>
            <Button variant="outline" size="sm" onClick={fetchPriorities}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Retry
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }
  
  if (priorities.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-green-500" />
            All Clear
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-6 text-muted-foreground">
            <p>No urgent items requiring attention</p>
            <p className="text-sm mt-1">Great work staying on top of things!</p>
          </div>
        </CardContent>
      </Card>
    );
  }
  
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-orange-500" />
          Top Priorities
        </CardTitle>
        <Button variant="ghost" size="sm" onClick={fetchPriorities}>
          <RefreshCw className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {priorities.map((item) => {
            const Icon = categoryIcons[item.category] || AlertTriangle;
            const style = urgencyStyles[item.urgency];
            
            return (
              <Link
                key={item.id}
                href={item.link}
                className={`block p-3 rounded-lg border transition-colors hover:bg-gray-50 ${style.border}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <div className={`p-2 rounded-full ${style.bg}`}>
                      <Icon className={`h-4 w-4 ${style.text}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium truncate">{item.clientName}</span>
                        <span
                          className={`px-2 py-0.5 text-xs rounded-full ${style.bg} ${style.text}`}
                        >
                          {urgencyLabels[item.urgency]}
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {item.message}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    {item.dueDate && (
                      <div className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        <span>
                          {new Date(item.dueDate).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          })}
                        </span>
                      </div>
                    )}
                    <ArrowRight className="h-4 w-4" />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
        
        {priorities.length >= limit && (
          <div className="mt-4 text-center">
            <Link href="/dashboard/compliance">
              <Button variant="outline" size="sm">
                View All
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
