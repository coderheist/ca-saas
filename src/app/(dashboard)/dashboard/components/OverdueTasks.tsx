// ===========================================
// Overdue Tasks Component
// ===========================================
// Shows compliance tasks that are past due
// These require immediate attention
// ===========================================

'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AlertTriangle, Clock, ArrowRight, RefreshCw } from 'lucide-react';
import type { OverdueTask } from '@/domain/dashboard/dashboard.types';

// ===========================================
// Types
// ===========================================

interface OverdueTasksProps {
  initialData?: OverdueTask[];
  limit?: number;
}

// ===========================================
// Priority Styling
// ===========================================

const priorityStyles: Record<string, string> = {
  URGENT: 'bg-red-100 text-red-700',
  HIGH: 'bg-orange-100 text-orange-700',
  MEDIUM: 'bg-yellow-100 text-yellow-700',
  LOW: 'bg-gray-100 text-gray-700',
};

// ===========================================
// Component
// ===========================================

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
      
      // Use the priorities API and filter for overdue
      const res = await fetch(`/api/dashboard/priorities?category=COMPLIANCE_OVERDUE&limit=${limit}`);
      const data = await res.json();
      
      if (!data.success) {
        throw new Error(data.error?.message || 'Failed to load tasks');
      }
      
      // Transform priorities to overdue task format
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
      <Card className="border-red-200">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2 text-red-700">
            <AlertTriangle className="h-4 w-4" />
            Overdue Tasks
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
      <Card className="border-red-200">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2 text-red-700">
            <AlertTriangle className="h-4 w-4" />
            Overdue Tasks
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-4">
            <p className="text-red-600 text-sm mb-2">{error}</p>
            <Button variant="outline" size="sm" onClick={fetchTasks}>
              <RefreshCw className="h-3 w-3 mr-1" />
              Retry
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }
  
  if (tasks.length === 0) {
    return (
      <Card className="border-green-200 bg-green-50">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2 text-green-700">
            <Clock className="h-4 w-4" />
            No Overdue Tasks
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-green-600">All tasks are on schedule!</p>
        </CardContent>
      </Card>
    );
  }
  
  return (
    <Card className="border-red-200">
      <CardHeader className="pb-2 flex flex-row items-center justify-between">
        <CardTitle className="text-base flex items-center gap-2 text-red-700">
          <AlertTriangle className="h-4 w-4" />
          Overdue Tasks
          <span className="ml-1 px-1.5 py-0.5 text-xs bg-red-100 rounded-full">
            {tasks.length}
          </span>
        </CardTitle>
        <Button variant="ghost" size="sm" onClick={fetchTasks}>
          <RefreshCw className="h-3 w-3" />
        </Button>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {tasks.map((task) => (
            <Link
              key={task.id}
              href={task.link}
              className="block p-2 rounded border border-red-100 hover:bg-red-50 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm truncate">
                      {task.clientName}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 text-xs rounded ${
                        priorityStyles[task.priority] || priorityStyles.MEDIUM
                      }`}
                    >
                      {task.priority}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    {task.title}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs text-red-600 whitespace-nowrap">
                  <span>{task.daysOverdue}d overdue</span>
                  <ArrowRight className="h-3 w-3" />
                </div>
              </div>
            </Link>
          ))}
        </div>
        
        <Link href="/dashboard/compliance?status=OVERDUE">
          <Button variant="link" size="sm" className="w-full mt-2 text-red-600">
            View all overdue
            <ArrowRight className="h-3 w-3 ml-1" />
          </Button>
        </Link>
      </CardContent>
    </Card>
  );
}
