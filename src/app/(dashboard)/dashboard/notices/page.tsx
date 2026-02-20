'use client';

// ===========================================
// Notices Page
// ===========================================
// Display and manage government notices with AI summarization
// ===========================================

import { useState, useEffect, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import {
  AlertCircle,
  Upload,
  FileText,
  Clock,
  CheckCircle2,
  Search,
  Filter,
  RefreshCw,
  Building2,
  Calendar,
  Eye,
  Download,
  Sparkles,
  Plus,
  AlertTriangle,
  Info,
} from 'lucide-react';

// ===========================================
// Types
// ===========================================

type NoticeStatus = 'RECEIVED' | 'UNDER_REVIEW' | 'ACTION_REQUIRED' | 'RESPONSE_DRAFTED' | 'RESPONSE_SUBMITTED' | 'CLOSED' | 'ESCALATED';
type Department = 'INCOME_TAX' | 'GST' | 'ROC' | 'CUSTOMS' | 'FEMA' | 'OTHER';
type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

interface Notice {
  id: string;
  title: string;
  noticeType: string;
  department: Department;
  referenceNumber: string | null;
  dueDate: string | null;
  receivedDate: string;
  status: NoticeStatus;
  originalFileName: string;
  hasAnalysis: boolean;
  client: {
    id: string;
    businessName: string;
    gstin: string | null;
  };
  createdAt: string;
}

// ===========================================
// Status Badge Component
// ===========================================

function StatusBadge({ status }: { status: NoticeStatus }) {
  const config: Record<NoticeStatus, { color: string; icon: React.ElementType; label: string }> = {
    RECEIVED: { color: 'bg-slate-100 text-slate-700', icon: FileText, label: 'Received' },
    UNDER_REVIEW: { color: 'bg-blue-50 text-blue-700', icon: Eye, label: 'Under Review' },
    ACTION_REQUIRED: { color: 'bg-amber-50 text-amber-700', icon: AlertTriangle, label: 'Action Required' },
    RESPONSE_DRAFTED: { color: 'bg-purple-50 text-purple-700', icon: FileText, label: 'Draft Ready' },
    RESPONSE_SUBMITTED: { color: 'bg-emerald-50 text-emerald-700', icon: CheckCircle2, label: 'Submitted' },
    CLOSED: { color: 'bg-slate-100 text-slate-600', icon: CheckCircle2, label: 'Closed' },
    ESCALATED: { color: 'bg-red-50 text-red-700', icon: AlertCircle, label: 'Escalated' },
  };

  const { color, icon: Icon, label } = config[status] || config.RECEIVED;

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${color}`}>
      <Icon className="h-3 w-3" />
      {label}
    </span>
  );
}

// ===========================================
// Department Badge Component
// ===========================================

function DepartmentBadge({ department }: { department: Department }) {
  const config: Record<Department, { color: string; label: string }> = {
    INCOME_TAX: { color: 'bg-orange-50 text-orange-700', label: 'Income Tax' },
    GST: { color: 'bg-emerald-50 text-emerald-700', label: 'GST' },
    ROC: { color: 'bg-blue-50 text-blue-700', label: 'ROC' },
    CUSTOMS: { color: 'bg-purple-50 text-purple-700', label: 'Customs' },
    FEMA: { color: 'bg-red-50 text-red-700', label: 'FEMA' },
    OTHER: { color: 'bg-slate-100 text-slate-600', label: 'Other' },
  };

  const { color, label } = config[department] || config.OTHER;

  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${color}`}>
      {label}
    </span>
  );
}

// ===========================================
// Upload Dialog Component
// ===========================================

function UploadNoticeDialog({
  isOpen,
  onClose,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [clientId, setClientId] = useState('');
  const [title, setTitle] = useState('');
  const [department, setDepartment] = useState<Department>('OTHER');
  const [clients, setClients] = useState<Array<{ id: string; businessName: string }>>([]);
  const { toast } = useToast();

  useEffect(() => {
    if (isOpen) {
      // Fetch clients
      fetch('/api/clients')
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            setClients(data.data || []);
          }
        })
        .catch(console.error);
    }
  }, [isOpen]);

  const handleUpload = async () => {
    if (!file || !clientId || !title) {
      toast({ title: 'Missing Fields', description: 'Please fill all required fields', variant: 'destructive' });
      return;
    }

    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('clientId', clientId);
    formData.append('title', title);
    formData.append('department', department);

    try {
      const response = await fetch('/api/notices/upload', {
        method: 'POST',
        body: formData,
      });
      const result = await response.json();

      if (result.success) {
        toast({ title: 'Success', description: 'Notice uploaded successfully' });
        onSuccess();
        onClose();
        setFile(null);
        setTitle('');
        setClientId('');
      } else {
        toast({ title: 'Error', description: result.error?.message || 'Upload failed', variant: 'destructive' });
      }
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to upload notice', variant: 'destructive' });
    } finally {
      setUploading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 animate-fade-in">
      <Card className="w-full max-w-lg mx-4 shadow-xl animate-scale-in">
        <CardHeader className="border-b bg-slate-50/50">
          <CardTitle className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-primary/10">
              <Upload className="h-4 w-4 text-primary" />
            </div>
            Upload Notice
          </CardTitle>
          <CardDescription>Upload a PDF notice for AI-powered analysis</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 pt-5">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Client *</label>
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none"
            >
              <option value="">Select a client</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.businessName}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Title *</label>
            <Input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., GST Notice - Jan 2026"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Department</label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value as Department)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all outline-none"
            >
              <option value="INCOME_TAX">Income Tax</option>
              <option value="GST">GST</option>
              <option value="ROC">ROC</option>
              <option value="CUSTOMS">Customs</option>
              <option value="FEMA">FEMA</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">PDF File *</label>
            <div className="border-2 border-dashed border-primary/30 rounded-xl p-5 text-center bg-primary/5 hover:bg-primary/10 transition-colors">
              {file ? (
                <div className="flex items-center justify-center gap-2">
                  <div className="p-2 rounded-lg bg-primary/10">
                    <FileText className="h-5 w-5 text-primary" />
                  </div>
                  <span className="text-sm font-medium text-slate-700">{file.name}</span>
                  <Button variant="ghost" size="sm" onClick={() => setFile(null)} className="h-6 w-6 p-0 rounded-full">×</Button>
                </div>
              ) : (
                <label className="cursor-pointer">
                  <Upload className="h-8 w-8 mx-auto text-primary/60 mb-2" />
                  <p className="text-sm font-medium text-slate-600">Click to select PDF</p>
                  <p className="text-xs text-slate-400 mt-1">PDF files only, max 10MB</p>
                  <input
                    type="file"
                    accept=".pdf,application/pdf"
                    className="hidden"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                </label>
              )}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={onClose} disabled={uploading}>Cancel</Button>
            <Button onClick={handleUpload} disabled={uploading}>
              {uploading ? <RefreshCw className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
              Upload
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ===========================================
// Main Component
// ===========================================

export default function NoticesPage() {
  const { data: session } = useSession();
  const { toast } = useToast();
  const router = useRouter();
  const [notices, setNotices] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<NoticeStatus | 'ALL'>('ALL');
  const [departmentFilter, setDepartmentFilter] = useState<Department | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showUploadDialog, setShowUploadDialog] = useState(false);

  const fetchNotices = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (departmentFilter !== 'ALL') params.set('department', departmentFilter);
      if (searchQuery) params.set('search', searchQuery);

      const response = await fetch(`/api/notices/list?${params.toString()}`);
      const data = await response.json();
      
      if (data.success) {
        setNotices(data.data || []);
      } else {
        setError(data.error?.message || 'Failed to fetch notices');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch notices');
      toast({
        title: 'Error',
        description: 'Failed to load notices',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [statusFilter, departmentFilter, searchQuery, toast]);

  useEffect(() => {
    fetchNotices();
  }, [fetchNotices]);

  const stats = {
    total: notices.length,
    received: notices.filter(n => n.status === 'RECEIVED').length,
    underReview: notices.filter(n => n.status === 'UNDER_REVIEW').length,
    actionRequired: notices.filter(n => n.status === 'ACTION_REQUIRED').length,
  };

  const handleViewNotice = (noticeId: string) => {
    router.push(`/dashboard/notices/${noticeId}`);
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5">
                <FileText className="h-5 w-5 text-primary" />
              </div>
              <Skeleton className="h-8 w-32" />
            </div>
            <Skeleton className="h-4 w-64 mt-2" />
          </div>
          <Skeleton className="h-10 w-36" />
        </div>
        <div className="grid gap-4 md:grid-cols-4">
          {[...Array(4)].map((_, i) => (
            <Card key={i} className="overflow-hidden border-l-4 border-l-slate-200">
              <CardContent className="pt-4 pb-4">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-10 w-10 rounded-xl" />
                  <div className="space-y-2">
                    <Skeleton className="h-3 w-20" />
                    <Skeleton className="h-6 w-12" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
        <Card>
          <CardContent className="pt-6">
            <div className="flex gap-4">
              <Skeleton className="h-10 flex-1" />
              <Skeleton className="h-10 w-32" />
              <Skeleton className="h-10 w-32" />
            </div>
          </CardContent>
        </Card>
        {[...Array(3)].map((_, i) => (
          <Card key={i}>
            <CardContent className="pt-6">
              <div className="flex items-start gap-4">
                <Skeleton className="h-12 w-12 rounded-xl" />
                <div className="flex-1 space-y-3">
                  <Skeleton className="h-5 w-64" />
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-4 w-full" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5">
              <FileText className="h-5 w-5 text-primary" />
            </div>
            Notices
          </h1>
          <p className="text-slate-500 mt-1 ml-12">Manage government notices with AI-powered analysis</p>
        </div>
        <Button onClick={() => setShowUploadDialog(true)} className="gap-2">
          <Plus className="h-4 w-4" />
          Upload Notice
        </Button>
      </div>

      {/* Disclaimer Banner */}
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50/50 border border-blue-200/50 rounded-xl p-4 flex items-start gap-3">
        <div className="p-2 rounded-lg bg-blue-100">
          <Info className="h-4 w-4 text-blue-600" />
        </div>
        <div className="text-sm">
          <p className="font-semibold text-blue-800">AI-Assisted Analysis</p>
          <p className="text-blue-600/80 mt-0.5">AI summaries are for informational purposes only. Human review is mandatory. Always consult a qualified CA for professional advice.</p>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card className="overflow-hidden border-l-4 border-l-primary">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-primary/10 rounded-xl">
                <FileText className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Total Notices</p>
                <p className="text-2xl font-bold text-slate-800">{stats.total}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="overflow-hidden border-l-4 border-l-slate-400">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-slate-100 rounded-xl">
                <FileText className="h-5 w-5 text-slate-600" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Received</p>
                <p className="text-2xl font-bold text-slate-800">{stats.received}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="overflow-hidden border-l-4 border-l-blue-500">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-blue-50 rounded-xl">
                <Eye className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Under Review</p>
                <p className="text-2xl font-bold text-slate-800">{stats.underReview}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="overflow-hidden border-l-4 border-l-amber-500">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-amber-50 rounded-xl">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Action Required</p>
                <p className="text-2xl font-bold text-slate-800">{stats.actionRequired}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card className="border-slate-200">
        <CardContent className="pt-5 pb-5">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  type="text"
                  placeholder="Search by title, reference, or client..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as NoticeStatus | 'ALL')}
                className="px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
              >
                <option value="ALL">All Status</option>
                <option value="RECEIVED">Received</option>
                <option value="UNDER_REVIEW">Under Review</option>
                <option value="ACTION_REQUIRED">Action Required</option>
                <option value="RESPONSE_DRAFTED">Draft Ready</option>
                <option value="RESPONSE_SUBMITTED">Submitted</option>
                <option value="CLOSED">Closed</option>
              </select>
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value as Department | 'ALL')}
                className="px-3 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
              >
                <option value="ALL">All Departments</option>
                <option value="INCOME_TAX">Income Tax</option>
                <option value="GST">GST</option>
                <option value="ROC">ROC</option>
                <option value="CUSTOMS">Customs</option>
                <option value="FEMA">FEMA</option>
                <option value="OTHER">Other</option>
              </select>
              <Button variant="outline" onClick={fetchNotices} className="h-10 w-10 p-0">
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Notices List */}
      <div className="space-y-3">
        {notices.length === 0 ? (
          <Card className="border-dashed border-2 border-slate-200">
            <CardContent className="py-12 text-center">
              <div className="p-3 rounded-xl bg-slate-100 w-fit mx-auto mb-4">
                <FileText className="h-8 w-8 text-slate-400" />
              </div>
              <h3 className="text-lg font-semibold text-slate-800 mb-2">No notices found</h3>
              <p className="text-slate-500 mb-4 max-w-sm mx-auto">
                {searchQuery || statusFilter !== 'ALL' || departmentFilter !== 'ALL'
                  ? 'Try adjusting your filters'
                  : 'Upload a notice to get started with AI analysis'}
              </p>
              <Button onClick={() => setShowUploadDialog(true)} className="gap-2">
                <Upload className="h-4 w-4" />
                Upload First Notice
              </Button>
            </CardContent>
          </Card>
        ) : (
          notices.map((notice) => (
            <Card
              key={notice.id}
              className="group hover:shadow-card-hover transition-all duration-200 cursor-pointer border-slate-200 hover:border-primary/30"
              onClick={() => handleViewNotice(notice.id)}
            >
              <CardContent className="p-5">
                <div className="flex flex-col lg:flex-row lg:items-start gap-4">
                  <div className="flex-1 space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                          <h3 className="font-semibold text-slate-800 group-hover:text-primary transition-colors">{notice.title}</h3>
                          <StatusBadge status={notice.status} />
                          <DepartmentBadge department={notice.department} />
                        </div>
                        {notice.referenceNumber && (
                          <p className="text-sm text-slate-500">
                            Ref: {notice.referenceNumber}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-4 text-sm">
                      <div className="flex items-center gap-1.5 text-slate-500">
                        <Building2 className="h-4 w-4" />
                        {notice.client.businessName}
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-500">
                        <Calendar className="h-4 w-4" />
                        Received: {new Date(notice.receivedDate).toLocaleDateString()}
                      </div>
                      {notice.dueDate && (
                        <div className="flex items-center gap-1.5 text-slate-500">
                          <Clock className="h-4 w-4" />
                          Due: {new Date(notice.dueDate).toLocaleDateString()}
                        </div>
                      )}
                      {notice.hasAnalysis && (
                        <div className="flex items-center gap-1.5 text-primary font-medium">
                          <Sparkles className="h-4 w-4" />
                          AI Analyzed
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex lg:flex-col gap-2" onClick={(e) => e.stopPropagation()}>
                    <Button variant="outline" size="sm" onClick={() => handleViewNotice(notice.id)} className="gap-2">
                      <Eye className="h-4 w-4" />
                      View
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Upload Dialog */}
      <UploadNoticeDialog
        isOpen={showUploadDialog}
        onClose={() => setShowUploadDialog(false)}
        onSuccess={fetchNotices}
      />
    </div>
  );
}
