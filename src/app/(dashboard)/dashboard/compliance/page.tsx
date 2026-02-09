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
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
  PENDING: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  IN_PROGRESS: 'bg-blue-100 text-blue-800 border-blue-200',
  COMPLETED: 'bg-green-100 text-green-800 border-green-200',
  OVERDUE: 'bg-red-100 text-red-800 border-red-200',
  CANCELLED: 'bg-gray-100 text-gray-800 border-gray-200',
};

const PRIORITY_COLORS = {
  LOW: 'bg-gray-100 text-gray-700',
  MEDIUM: 'bg-blue-100 text-blue-700',
  HIGH: 'bg-orange-100 text-orange-700',
  URGENT: 'bg-red-100 text-red-700',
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
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Calendar className="h-6 w-6" />
            Compliance Calendar
          </h1>
          <p className="text-gray-500 mt-1">
            Track and manage all compliance deadlines
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={() => setShowFilters(!showFilters)}
            className="gap-2"
          >
            <Filter className="h-4 w-4" />
            Filters
            {(statusFilter !== 'ALL' || taskTypeFilter !== 'ALL') && (
              <span className="bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full text-xs">
                Active
              </span>
            )}
          </Button>

          <Button
            onClick={handleGenerateTasks}
            disabled={generating}
            className="gap-2"
          >
            {generating ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Generate Tasks
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-100 rounded-lg">
                <FileText className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{total}</p>
                <p className="text-sm text-gray-500">Total Tasks</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-yellow-100 rounded-lg">
                <Clock className="h-5 w-5 text-yellow-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.pending}</p>
                <p className="text-sm text-gray-500">Pending</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-red-100 rounded-lg">
                <AlertTriangle className="h-5 w-5 text-red-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.overdue}</p>
                <p className="text-sm text-gray-500">Overdue</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-green-100 rounded-lg">
                <CheckCircle className="h-5 w-5 text-green-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.completed}</p>
                <p className="text-sm text-gray-500">Completed</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      {showFilters && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-wrap gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Status
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as StatusFilter);
                    setPage(1);
                  }}
                  className="px-3 py-2 border rounded-md text-sm"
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
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Task Type
                </label>
                <select
                  value={taskTypeFilter}
                  onChange={(e) => {
                    setTaskTypeFilter(e.target.value as TaskTypeFilter);
                    setPage(1);
                  }}
                  className="px-3 py-2 border rounded-md text-sm"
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
                    className="text-gray-500"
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
      <Card>
        <CardHeader>
          <CardTitle>Compliance Tasks</CardTitle>
          <CardDescription>
            {total} {total === 1 ? 'task' : 'tasks'} found
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <RefreshCw className="h-8 w-8 animate-spin text-gray-400" />
            </div>
          ) : tasks.length === 0 ? (
            <div className="text-center py-12">
              <Calendar className="h-12 w-12 text-gray-300 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                No tasks found
              </h3>
              <p className="text-gray-500 mb-4">
                {statusFilter !== 'ALL' || taskTypeFilter !== 'ALL'
                  ? 'Try adjusting your filters'
                  : 'Generate tasks to get started'}
              </p>
              {statusFilter === 'ALL' && taskTypeFilter === 'ALL' && (
                <Button onClick={handleGenerateTasks} disabled={generating}>
                  Generate Tasks
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {tasks.map((task) => {
                const daysUntilDue = getDaysUntilDue(task.dueDate);
                const isDueSoon = daysUntilDue >= 0 && daysUntilDue <= 3;

                return (
                  <div
                    key={task.id}
                    className={`p-4 border rounded-lg hover:shadow-sm transition-shadow ${
                      task.status === 'OVERDUE' ? 'border-red-200 bg-red-50' : ''
                    }`}
                  >
                    <div className="flex flex-col md:flex-row md:items-center gap-4">
                      {/* Task Info */}
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <h4 className="font-medium text-gray-900">
                            {TASK_TYPE_LABELS[task.taskType] || task.taskType}
                          </h4>
                          <span className={`px-2 py-0.5 text-xs rounded border ${STATUS_COLORS[task.status]}`}>
                            {task.status}
                          </span>
                          <span className={`px-2 py-0.5 text-xs rounded ${PRIORITY_COLORS[task.priority]}`}>
                            {task.priority}
                          </span>
                        </div>

                        <div className="flex items-center gap-4 text-sm text-gray-500">
                          <span className="flex items-center gap-1">
                            <Building2 className="h-4 w-4" />
                            {task.client.businessName}
                          </span>
                          <span>Period: {task.period}</span>
                        </div>

                        {task.description && (
                          <p className="text-sm text-gray-600 mt-1">
                            {task.description}
                          </p>
                        )}
                      </div>

                      {/* Due Date */}
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <p className={`text-sm font-medium ${
                            task.status === 'OVERDUE' 
                              ? 'text-red-600' 
                              : isDueSoon 
                                ? 'text-orange-600' 
                                : 'text-gray-900'
                          }`}>
                            {formatDate(task.dueDate)}
                          </p>
                          <p className={`text-xs ${
                            task.status === 'OVERDUE' 
                              ? 'text-red-500' 
                              : isDueSoon 
                                ? 'text-orange-500' 
                                : 'text-gray-500'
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
                              className="gap-1"
                            >
                              <CheckCircle className="h-4 w-4" />
                              Complete
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelectedTask(task);
                                setShowOverrideModal(true);
                              }}
                              className="gap-1 text-gray-600"
                            >
                              <XCircle className="h-4 w-4" />
                              Cancel
                            </Button>
                          </div>
                        )}

                        {task.status === 'COMPLETED' && task.completedAt && (
                          <div className="text-xs text-gray-500">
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
            <div className="flex items-center justify-between mt-6 pt-4 border-t">
              <p className="text-sm text-gray-500">
                Showing {tasks.length} of {total} tasks
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-sm text-gray-500">Page {page}</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(p => p + 1)}
                  disabled={!hasMore}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Complete Task Modal */}
      {showCompleteModal && selectedTask && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <h3 className="text-lg font-semibold mb-4">Complete Task</h3>
            <p className="text-gray-600 mb-4">
              Mark <strong>{TASK_TYPE_LABELS[selectedTask.taskType]}</strong> for{' '}
              <strong>{selectedTask.client.businessName}</strong> as complete?
            </p>

            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Notes (optional)
              </label>
              <textarea
                value={completionNotes}
                onChange={(e) => setCompletionNotes(e.target.value)}
                className="w-full px-3 py-2 border rounded-md text-sm"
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
              <Button onClick={handleCompleteTask} disabled={submitting}>
                {submitting ? 'Completing...' : 'Mark Complete'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Override/Cancel Task Modal */}
      {showOverrideModal && selectedTask && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <h3 className="text-lg font-semibold mb-4">Cancel Task</h3>
            <p className="text-gray-600 mb-4">
              Cancel <strong>{TASK_TYPE_LABELS[selectedTask.taskType]}</strong> for{' '}
              <strong>{selectedTask.client.businessName}</strong>?
            </p>

            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Reason <span className="text-red-500">*</span>
              </label>
              <select
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                className="w-full px-3 py-2 border rounded-md text-sm"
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
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Explanation <span className="text-red-500">*</span>
              </label>
              <textarea
                value={overrideNotes}
                onChange={(e) => setOverrideNotes(e.target.value)}
                className="w-full px-3 py-2 border rounded-md text-sm"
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
