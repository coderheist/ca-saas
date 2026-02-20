'use client';

import { useState, useEffect, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import { 
  Calendar, 
  CheckCircle, 
  Clock, 
  AlertTriangle, 
  ChevronLeft, 
  ChevronRight,
  Filter,
  RefreshCw,
  X,
  FileText,
  Building2,
  XCircle,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';

// Types
interface ComplianceTask {
  id: string;
  taskType: string;
  title: string;
  description: string | null;
  dueDate: string;
  period: string | null;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE' | 'CANCELLED';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  client: {
    id: string;
    businessName: string;
    gstin?: string | null;
  };
  completedAt?: string | null;
  completedById?: string | null;
}

interface TaskListResponse {
  tasks: ComplianceTask[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
  summary: {
    pending: number;
    overdue: number;
    completed: number;
    dueSoon: number;
  };
}

type StatusFilter = 'ALL' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE' | 'CANCELLED';
type TaskTypeFilter = 'ALL' | 'GSTR1_FILING' | 'GSTR3B_FILING' | 'GSTR9_FILING' | 'ITR_FILING' | 'TDS_RETURN' | 'ADVANCE_TAX';

const STATUS_COLORS = {
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  IN_PROGRESS: 'bg-blue-50 text-blue-700 border-blue-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  OVERDUE: 'bg-red-50 text-red-700 border-red-200',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200',
};

const PRIORITY_COLORS = {
  LOW: 'bg-slate-100 text-slate-600',
  MEDIUM: 'bg-blue-50 text-blue-600',
  HIGH: 'bg-orange-50 text-orange-600',
  URGENT: 'bg-red-50 text-red-600',
};

const TASK_TYPE_LABELS: Record<string, string> = {
  GSTR1_FILING: 'GSTR-1',
  GSTR3B_FILING: 'GSTR-3B',
  GSTR9_FILING: 'GSTR-9 (Annual)',
  GSTR9C_FILING: 'GSTR-9C (Audit)',
  GST_RECONCILIATION: 'GST Reconciliation',
  GST_PAYMENT: 'GST Payment',
  ITR_FILING: 'Income Tax Return',
  TDS_RETURN: 'TDS Return',
  TDS_PAYMENT: 'TDS Payment',
  ADVANCE_TAX: 'Advance Tax',
  ANNUAL_RETURN: 'Annual Return (ROC)',
  BOARD_MEETING: 'Board Meeting',
  AGM: 'AGM',
  NOTICE_RESPONSE: 'Notice Response',
  AUDIT: 'Audit',
  CUSTOM: 'Custom Task',
};

export default function ComplianceCalendarPage() {
  const { data: session } = useSession();
  const { toast } = useToast();

  // State
  const [tasks, setTasks] = useState<ComplianceTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [summary, setSummary] = useState({ pending: 0, overdue: 0, completed: 0, dueSoon: 0 });

  // Filters
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [taskTypeFilter, setTaskTypeFilter] = useState<TaskTypeFilter>('ALL');
  const [showFilters, setShowFilters] = useState(false);

  // Selected task for actions
  const [selectedTask, setSelectedTask] = useState<ComplianceTask | null>(null);
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [showOverrideModal, setShowOverrideModal] = useState(false);
  const [completionNotes, setCompletionNotes] = useState('');
  const [overrideReason, setOverrideReason] = useState<string>('');
  const [overrideNotes, setOverrideNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Fetch tasks
  const fetchTasks = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '20',
      });

      if (statusFilter !== 'ALL') {
        params.set('status', statusFilter);
      }
      if (taskTypeFilter !== 'ALL') {
        params.set('taskType', taskTypeFilter);
      }

      const response = await fetch(`/api/compliance/list?${params}`);
      
      if (!response.ok) {
        throw new Error('Failed to fetch tasks');
      }

      const data: TaskListResponse = await response.json();
      setTasks(data.tasks);
      setTotal(data.total);
      setHasMore(data.hasMore);
      setSummary(data.summary);
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to load compliance tasks',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, taskTypeFilter, toast]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  // Generate tasks
  const handleGenerateTasks = async () => {
    setGenerating(true);
    try {
      const response = await fetch('/api/compliance/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          month: new Date().getMonth() + 1,
          year: new Date().getFullYear(),
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to generate tasks');
      }

      const data = await response.json();
      toast({
        title: 'Tasks Generated',
        description: `Generated ${data.tasksCreated} new tasks for ${data.clientsProcessed} clients`,
      });

      // Refresh task list
      fetchTasks();
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to generate tasks',
        variant: 'destructive',
      });
    } finally {
      setGenerating(false);
    }
  };

  // Complete task
  const handleCompleteTask = async () => {
    if (!selectedTask) return;

    setSubmitting(true);
    try {
      const response = await fetch('/api/compliance/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskId: selectedTask.id,
          notes: completionNotes || undefined,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to complete task');
      }

      toast({
        title: 'Task Completed',
        description: `${TASK_TYPE_LABELS[selectedTask.taskType]} for ${selectedTask.client.businessName} marked as complete`,
      });

      setShowCompleteModal(false);
      setSelectedTask(null);
      setCompletionNotes('');
      fetchTasks();
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to complete task',
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Override task
  const handleOverrideTask = async () => {
    if (!selectedTask || !overrideReason) return;

    setSubmitting(true);
    try {
      const response = await fetch('/api/compliance/override', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taskId: selectedTask.id,
          reason: overrideReason,
          notes: overrideNotes,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to override task');
      }

      toast({
        title: 'Task Cancelled',
        description: `${TASK_TYPE_LABELS[selectedTask.taskType]} for ${selectedTask.client.businessName} has been cancelled`,
      });

      setShowOverrideModal(false);
      setSelectedTask(null);
      setOverrideReason('');
      setOverrideNotes('');
      fetchTasks();
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to override task',
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Summary stats from API
  const stats = summary;

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const getDaysUntilDue = (dueDate: string) => {
    const due = new Date(dueDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    due.setHours(0, 0, 0, 0);
    const diffTime = due.getTime() - today.getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <div className="p-2 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5">
              <Calendar className="h-5 w-5 text-primary" />
            </div>
            Compliance Calendar
          </h1>
          <p className="text-slate-500 mt-1 text-sm">
            Track and manage all compliance deadlines
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={() => setShowFilters(!showFilters)}
            className="gap-2 hover:bg-slate-50"
          >
            <Filter className="h-4 w-4" />
            Filters
            {(statusFilter !== 'ALL' || taskTypeFilter !== 'ALL') && (
              <span className="bg-primary/10 text-primary px-2 py-0.5 rounded-full text-xs font-medium">
                Active
              </span>
            )}
          </Button>

          <Button
            onClick={handleGenerateTasks}
            disabled={generating}
            className="gap-2 bg-primary hover:bg-primary/90 shadow-sm"
          >
            {generating ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            Generate Tasks
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="overflow-hidden border-l-4 border-l-primary">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-primary/10 rounded-xl">
                <FileText className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-800">{total}</p>
                <p className="text-xs font-medium text-slate-500">Total Tasks</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-l-4 border-l-amber-500">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-amber-50 rounded-xl">
                <Clock className="h-5 w-5 text-amber-600" />
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-800">{stats.pending}</p>
                <p className="text-xs font-medium text-slate-500">Pending</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-l-4 border-l-red-500">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-red-50 rounded-xl">
                <AlertTriangle className="h-5 w-5 text-red-600" />
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-800">{stats.overdue}</p>
                <p className="text-xs font-medium text-slate-500">Overdue</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-l-4 border-l-emerald-500">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-emerald-50 rounded-xl">
                <CheckCircle className="h-5 w-5 text-emerald-600" />
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-800">{stats.completed}</p>
                <p className="text-xs font-medium text-slate-500">Completed</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      {showFilters && (
        <Card className="overflow-hidden">
          <CardContent className="p-4">
            <div className="flex flex-wrap gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Status
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as StatusFilter);
                    setPage(1);
                  }}
                  className="h-10 px-3 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
                >
                  <option value="ALL">All Status</option>
                  <option value="PENDING">Pending</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="OVERDUE">Overdue</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Task Type
                </label>
                <select
                  value={taskTypeFilter}
                  onChange={(e) => {
                    setTaskTypeFilter(e.target.value as TaskTypeFilter);
                    setPage(1);
                  }}
                  className="h-10 px-3 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
                >
                  <option value="ALL">All Types</option>
                  <option value="GSTR1_FILING">GSTR-1</option>
                  <option value="GSTR3B_FILING">GSTR-3B</option>
                  <option value="GSTR9_FILING">GSTR-9 (Annual)</option>
                  <option value="ITR_FILING">Income Tax Return</option>
                  <option value="TDS_RETURN">TDS Return</option>
                  <option value="ADVANCE_TAX">Advance Tax</option>
                </select>
              </div>

              {(statusFilter !== 'ALL' || taskTypeFilter !== 'ALL') && (
                <div className="flex items-end">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setStatusFilter('ALL');
                      setTaskTypeFilter('ALL');
                      setPage(1);
                    }}
                    className="text-slate-500 hover:text-slate-700"
                  >
                    <X className="h-4 w-4 mr-1" />
                    Clear Filters
                  </Button>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Task List */}
      <Card className="overflow-hidden">
        <CardHeader className="border-b bg-gradient-to-r from-slate-50 to-white">
          <CardTitle className="text-base font-semibold text-slate-800">Compliance Tasks</CardTitle>
          <CardDescription className="text-sm">
            {total} {total === 1 ? 'task' : 'tasks'} found
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="p-4 border rounded-xl bg-slate-50/50">
                  <div className="flex items-center justify-between">
                    <div className="space-y-2 flex-1">
                      <div className="flex items-center gap-2">
                        <Skeleton className="h-5 w-24" />
                        <Skeleton className="h-5 w-16 rounded-full" />
                        <Skeleton className="h-5 w-14 rounded-full" />
                      </div>
                      <Skeleton className="h-4 w-48" />
                    </div>
                    <div className="text-right space-y-1">
                      <Skeleton className="h-4 w-20 ml-auto" />
                      <Skeleton className="h-3 w-16 ml-auto" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : tasks.length === 0 ? (
            <div className="text-center py-16">
              <div className="mx-auto w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mb-4">
                <Calendar className="h-8 w-8 text-slate-400" />
              </div>
              <h3 className="text-lg font-semibold text-slate-800 mb-2">
                No tasks found
              </h3>
              <p className="text-slate-500 mb-6 max-w-sm mx-auto">
                {statusFilter !== 'ALL' || taskTypeFilter !== 'ALL'
                  ? 'Try adjusting your filters'
                  : 'Generate tasks to get started'}
              </p>
              {statusFilter === 'ALL' && taskTypeFilter === 'ALL' && (
                <Button onClick={handleGenerateTasks} disabled={generating} className="bg-primary hover:bg-primary/90">
                  <Sparkles className="h-4 w-4 mr-2" />
                  Generate Tasks
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {tasks.map((task) => {
                const daysUntilDue = getDaysUntilDue(task.dueDate);
                const isDueSoon = daysUntilDue >= 0 && daysUntilDue <= 3;

                return (
                  <div
                    key={task.id}
                    className={`p-4 border rounded-xl transition-all duration-200 hover:shadow-md ${
                      task.status === 'OVERDUE' 
                        ? 'border-red-200 bg-gradient-to-r from-red-50/80 to-white' 
                        : 'border-slate-200 bg-gradient-to-r from-slate-50/50 to-white hover:border-primary/30'
                    }`}
                  >
                    <div className="flex flex-col md:flex-row md:items-center gap-4">
                      {/* Task Info */}
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                          <h4 className="font-semibold text-slate-800">
                            {TASK_TYPE_LABELS[task.taskType] || task.taskType}
                          </h4>
                          <span className={`px-2 py-0.5 text-xs font-medium rounded-full border ${STATUS_COLORS[task.status]}`}>
                            {task.status}
                          </span>
                          <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${PRIORITY_COLORS[task.priority]}`}>
                            {task.priority}
                          </span>
                        </div>

                        <div className="flex items-center gap-4 text-sm text-slate-500">
                          <span className="flex items-center gap-1.5">
                            <Building2 className="h-3.5 w-3.5" />
                            {task.client.businessName}
                          </span>
                          <span className="text-slate-400">•</span>
                          <span>Period: {task.period}</span>
                        </div>

                        {task.description && (
                          <p className="text-sm text-slate-500 mt-1.5">
                            {task.description}
                          </p>
                        )}
                      </div>

                      {/* Due Date */}
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <p className={`text-sm font-semibold ${
                            task.status === 'OVERDUE' 
                              ? 'text-red-600' 
                              : isDueSoon 
                                ? 'text-amber-600' 
                                : 'text-slate-800'
                          }`}>
                            {formatDate(task.dueDate)}
                          </p>
                          <p className={`text-xs ${
                            task.status === 'OVERDUE' 
                              ? 'text-red-500' 
                              : isDueSoon 
                                ? 'text-amber-500' 
                                : 'text-slate-500'
                          }`}>
                            {task.status === 'COMPLETED' 
                              ? 'Completed'
                              : task.status === 'CANCELLED'
                                ? 'Cancelled'
                                : daysUntilDue < 0 
                                  ? `${Math.abs(daysUntilDue)} days overdue`
                                  : daysUntilDue === 0 
                                    ? 'Due today'
                                    : `${daysUntilDue} days left`
                            }
                          </p>
                        </div>

                        {/* Actions */}
                        {task.status !== 'COMPLETED' && task.status !== 'CANCELLED' && (
                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              onClick={() => {
                                setSelectedTask(task);
                                setShowCompleteModal(true);
                              }}
                              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 shadow-sm"
                            >
                              <CheckCircle className="h-3.5 w-3.5" />
                              Complete
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelectedTask(task);
                                setShowOverrideModal(true);
                              }}
                              className="gap-1.5 text-slate-600 hover:text-red-600 hover:border-red-200 hover:bg-red-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Cancel
                            </Button>
                          </div>
                        )}

                        {task.status === 'COMPLETED' && task.completedAt && (
                          <div className="text-xs text-slate-500 bg-emerald-50 px-2 py-1 rounded-lg">
                            Completed on {formatDate(task.completedAt)}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {(page > 1 || hasMore) && (
            <div className="flex items-center justify-between mt-6 pt-4 border-t border-slate-200">
              <p className="text-sm text-slate-500">
                Showing <span className="font-medium text-slate-700">{tasks.length}</span> of <span className="font-medium text-slate-700">{total}</span> tasks
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="hover:bg-slate-50"
                >
                  <ChevronLeft className="h-4 w-4 mr-1" />
                  Previous
                </Button>
                <span className="text-sm text-slate-500 px-2">Page {page}</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(p => p + 1)}
                  disabled={!hasMore}
                  className="hover:bg-slate-50"
                >
                  Next
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Complete Task Modal */}
      {showCompleteModal && selectedTask && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md mx-4 shadow-xl animate-scale-in">
            <h3 className="text-lg font-semibold text-slate-800 mb-4">Complete Task</h3>
            <p className="text-slate-600 mb-4">
              Mark <strong className="text-slate-800">{TASK_TYPE_LABELS[selectedTask.taskType]}</strong> for{' '}
              <strong className="text-slate-800">{selectedTask.client.businessName}</strong> as complete?
            </p>

            <div className="mb-4">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Notes (optional)
              </label>
              <textarea
                value={completionNotes}
                onChange={(e) => setCompletionNotes(e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
                rows={3}
                placeholder="Add any notes about this completion..."
              />
            </div>

            <div className="flex justify-end gap-3">
              <Button
                variant="outline"
                onClick={() => {
                  setShowCompleteModal(false);
                  setSelectedTask(null);
                  setCompletionNotes('');
                }}
              >
                Cancel
              </Button>
              <Button 
                onClick={handleCompleteTask} 
                disabled={submitting}
                className="bg-emerald-600 hover:bg-emerald-700"
              >
                {submitting ? 'Completing...' : 'Mark Complete'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Override/Cancel Task Modal */}
      {showOverrideModal && selectedTask && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md mx-4 shadow-xl animate-scale-in">
            <h3 className="text-lg font-semibold text-slate-800 mb-4">Cancel Task</h3>
            <p className="text-slate-600 mb-4">
              Cancel <strong className="text-slate-800">{TASK_TYPE_LABELS[selectedTask.taskType]}</strong> for{' '}
              <strong className="text-slate-800">{selectedTask.client.businessName}</strong>?
            </p>

            <div className="mb-4">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Reason <span className="text-red-500">*</span>
              </label>
              <select
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                className="w-full h-10 px-3 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
              >
                <option value="">Select a reason</option>
                <option value="NOT_APPLICABLE">Not Applicable</option>
                <option value="CLIENT_INACTIVE">Client Inactive</option>
                <option value="DUPLICATE">Duplicate Task</option>
                <option value="ERROR">Created in Error</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div className="mb-4">
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Explanation <span className="text-red-500">*</span>
              </label>
              <textarea
                value={overrideNotes}
                onChange={(e) => setOverrideNotes(e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
                rows={3}
                placeholder="Please explain why this task is being cancelled (min 10 characters)..."
              />
            </div>

            <div className="flex justify-end gap-3">
              <Button
                variant="outline"
                onClick={() => {
                  setShowOverrideModal(false);
                  setSelectedTask(null);
                  setOverrideReason('');
                  setOverrideNotes('');
                }}
              >
                Back
              </Button>
              <Button
                variant="destructive"
                onClick={handleOverrideTask}
                disabled={submitting || !overrideReason || overrideNotes.length < 10}
                className="bg-red-600 hover:bg-red-700"
              >
                {submitting ? 'Cancelling...' : 'Cancel Task'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
