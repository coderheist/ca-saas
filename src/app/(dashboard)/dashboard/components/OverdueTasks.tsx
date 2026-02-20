// ===========================================
// Overdue Tasks Component - Professional Style
// ===========================================

'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertTriangle, Clock, ArrowRight, RefreshCw, CheckCircle2 } from 'lucide-react';
import type { OverdueTask } from '@/domain/dashboard/dashboard.types';

interface OverdueTasksProps {
  initialData?: OverdueTask[];
  limit?: number;
}

const priorityStyles: Record<string, { bg: string; text: string }> = {
  URGENT: { bg: 'bg-red-100', text: 'text-red-700' },
  HIGH: { bg: 'bg-amber-100', text: 'text-amber-700' },
  MEDIUM: { bg: 'bg-blue-100', text: 'text-blue-700' },
  LOW: { bg: 'bg-slate-100', text: 'text-slate-600' },
};

export function OverdueTasks({ initialData, limit = 5 }: OverdueTasksProps) {
  const [tasks, setTasks] = useState<OverdueTask[]>(initialData || []);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);
  
  useEffect(() => {
    if (!initialData) {
      fetchTasks();
    }
  }, [initialData]);
  
  async function fetchTasks() {
    try {
      setLoading(true);
      setError(null);
      
      const res = await fetch(`/api/dashboard/priorities?category=COMPLIANCE_OVERDUE&limit=${limit}`);
      const data = await res.json();
      
      if (!data.success) {
        throw new Error(data.error?.message || 'Failed to load tasks');
      }
      
      const overdueTasks: OverdueTask[] = data.data.priorities.map((p: any) => ({
        id: p.sourceId,
        title: p.title,
        clientId: p.clientId,
        clientName: p.clientName,
        taskType: p.category,
        dueDate: new Date(p.dueDate),
        daysOverdue: p.daysUntilDue ? Math.abs(p.daysUntilDue) : 0,
        priority: p.urgency === 'CRITICAL' ? 'URGENT' : p.urgency,
        assignedTo: null,
        link: p.link,
      }));
      
      setTasks(overdueTasks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }
  
  if (loading) {
    return (
      <Card className="border-red-200/50">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-red-100">
              <AlertTriangle className="h-4 w-4 text-red-600" />
            </div>
            Overdue Tasks
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3 p-3 rounded-xl border">
                <Skeleton className="h-10 w-10 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3 w-3/4" />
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
      <Card className="border-red-200/50">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-red-100">
              <AlertTriangle className="h-4 w-4 text-red-600" />
            </div>
            Overdue Tasks
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-4">
            <p className="text-red-600 text-sm mb-3">{error}</p>
            <Button variant="outline" size="sm" onClick={fetchTasks}>
              <RefreshCw className="h-3 w-3 mr-2" />
              Try Again
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }
  
  if (tasks.length === 0) {
    return (
      <Card className="border-emerald-200/50 bg-gradient-to-br from-emerald-50/50 to-white">
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-emerald-100">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <span className="text-emerald-700">No Overdue Tasks</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-emerald-600">All tasks are on schedule!</p>
        </CardContent>
      </Card>
    );
  }
  
  return (
    <Card className="border-red-200/50">
      <CardHeader className="pb-3 flex flex-row items-center justify-between">
        <CardTitle className="text-base flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-red-100">
            <AlertTriangle className="h-4 w-4 text-red-600" />
          </div>
          Overdue Tasks
          <span className="px-2 py-0.5 text-xs font-medium bg-red-100 text-red-700 rounded-full">
            {tasks.length}
          </span>
        </CardTitle>
        <Button variant="ghost" size="sm" onClick={fetchTasks} className="h-8 w-8 p-0">
          <RefreshCw className="h-3.5 w-3.5 text-slate-400" />
        </Button>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {tasks.map((task) => {
            const style = priorityStyles[task.priority] || priorityStyles.MEDIUM;
            return (
              <Link
                key={task.id}
                href={task.link}
                className="group flex items-center justify-between gap-3 p-3 rounded-xl border border-red-100 
                         bg-gradient-to-r from-red-50/50 to-white hover:from-red-50 hover:border-red-200 
                         transition-all duration-200"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="font-medium text-sm text-slate-900 truncate">
                      {task.clientName}
                    </span>
                    <span className={`px-1.5 py-0.5 text-[10px] font-medium rounded ${style.bg} ${style.text}`}>
                      {task.priority}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 truncate">
                    {task.title}
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="text-xs font-medium text-red-600 bg-red-50 px-2 py-1 rounded-lg">
                    {task.daysOverdue}d late
                  </span>
                  <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-red-500 group-hover:translate-x-0.5 transition-all" />
                </div>
              </Link>
            );
          })}
        </div>
        
        <Link href="/dashboard/compliance?status=OVERDUE" className="block mt-3">
          <Button variant="ghost" size="sm" className="w-full text-red-600 hover:text-red-700 hover:bg-red-50">
            View all overdue
            <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}
