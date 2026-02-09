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
    RECEIVED: { color: 'bg-gray-100 text-gray-800', icon: FileText, label: 'Received' },
    UNDER_REVIEW: { color: 'bg-blue-100 text-blue-800', icon: Eye, label: 'Under Review' },
    ACTION_REQUIRED: { color: 'bg-yellow-100 text-yellow-800', icon: AlertTriangle, label: 'Action Required' },
    RESPONSE_DRAFTED: { color: 'bg-purple-100 text-purple-800', icon: FileText, label: 'Draft Ready' },
    RESPONSE_SUBMITTED: { color: 'bg-green-100 text-green-800', icon: CheckCircle2, label: 'Submitted' },
    CLOSED: { color: 'bg-gray-100 text-gray-800', icon: CheckCircle2, label: 'Closed' },
    ESCALATED: { color: 'bg-red-100 text-red-800', icon: AlertCircle, label: 'Escalated' },
  };

  const { color, icon: Icon, label } = config[status] || config.RECEIVED;

  return (
    <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${color}`}>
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
    INCOME_TAX: { color: 'bg-orange-100 text-orange-800', label: 'Income Tax' },
    GST: { color: 'bg-green-100 text-green-800', label: 'GST' },
    ROC: { color: 'bg-blue-100 text-blue-800', label: 'ROC' },
    CUSTOMS: { color: 'bg-purple-100 text-purple-800', label: 'Customs' },
    FEMA: { color: 'bg-red-100 text-red-800', label: 'FEMA' },
    OTHER: { color: 'bg-gray-100 text-gray-800', label: 'Other' },
  };

  const { color, label } = config[department] || config.OTHER;

  return (
    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${color}`}>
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
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <Card className="w-full max-w-lg mx-4">
        <CardHeader>
          <CardTitle>Upload Notice</CardTitle>
          <CardDescription>Upload a PDF notice for AI-powered analysis</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Client *</label>
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full px-3 py-2 border rounded-md"
            >
              <option value="">Select a client</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>{c.businessName}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Title *</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., GST Notice - Jan 2026"
              className="w-full px-3 py-2 border rounded-md"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Department</label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value as Department)}
              className="w-full px-3 py-2 border rounded-md"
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
            <label className="block text-sm font-medium mb-1">PDF File *</label>
            <div className="border-2 border-dashed rounded-lg p-4 text-center">
              {file ? (
                <div className="flex items-center justify-center gap-2">
                  <FileText className="h-5 w-5 text-primary" />
                  <span className="text-sm">{file.name}</span>
                  <Button variant="ghost" size="sm" onClick={() => setFile(null)}>×</Button>
                </div>
              ) : (
                <label className="cursor-pointer">
                  <Upload className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
                  <p className="text-sm text-muted-foreground">Click to select PDF</p>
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
          <div className="flex justify-end gap-2 pt-4">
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
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold">Notices</h1>
        </div>
        <div className="flex items-center justify-center h-64">
          <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Notices</h1>
          <p className="text-muted-foreground">Manage government notices with AI-powered analysis</p>
        </div>
        <Button onClick={() => setShowUploadDialog(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Upload Notice
        </Button>
      </div>

      {/* Disclaimer Banner */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 flex items-start gap-3">
        <Info className="h-5 w-5 text-blue-500 flex-shrink-0 mt-0.5" />
        <div className="text-sm text-blue-800">
          <p className="font-medium">AI-Assisted Analysis</p>
          <p className="text-blue-600">AI summaries are for informational purposes only. Human review is mandatory. Always consult a qualified CA for professional advice.</p>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Notices</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Received</CardTitle>
            <FileText className="h-4 w-4 text-gray-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.received}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Under Review</CardTitle>
            <Eye className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.underReview}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Action Required</CardTitle>
            <AlertTriangle className="h-4 w-4 text-yellow-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.actionRequired}</div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search by title, reference, or client..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as NoticeStatus | 'ALL')}
                className="px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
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
                className="px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="ALL">All Departments</option>
                <option value="INCOME_TAX">Income Tax</option>
                <option value="GST">GST</option>
                <option value="ROC">ROC</option>
                <option value="CUSTOMS">Customs</option>
                <option value="FEMA">FEMA</option>
                <option value="OTHER">Other</option>
              </select>
              <Button variant="outline" onClick={fetchNotices}>
                <RefreshCw className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Notices List */}
      <div className="space-y-4">
        {notices.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <FileText className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold mb-2">No notices found</h3>
              <p className="text-muted-foreground mb-4">
                {searchQuery || statusFilter !== 'ALL' || departmentFilter !== 'ALL'
                  ? 'Try adjusting your filters'
                  : 'Upload a notice to get started with AI analysis'}
              </p>
              <Button onClick={() => setShowUploadDialog(true)}>
                <Upload className="mr-2 h-4 w-4" />
                Upload First Notice
              </Button>
            </CardContent>
          </Card>
        ) : (
          notices.map((notice) => (
            <Card
              key={notice.id}
              className="hover:shadow-md transition-shadow cursor-pointer"
              onClick={() => handleViewNotice(notice.id)}
            >
              <CardContent className="pt-6">
                <div className="flex flex-col lg:flex-row lg:items-start gap-4">
                  <div className="flex-1 space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <h3 className="font-semibold">{notice.title}</h3>
                          <StatusBadge status={notice.status} />
                          <DepartmentBadge department={notice.department} />
                        </div>
                        {notice.referenceNumber && (
                          <p className="text-sm text-muted-foreground">
                            Ref: {notice.referenceNumber}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-4 text-sm">
                      <div className="flex items-center gap-1 text-muted-foreground">
                        <Building2 className="h-4 w-4" />
                        {notice.client.businessName}
                      </div>
                      <div className="flex items-center gap-1 text-muted-foreground">
                        <Calendar className="h-4 w-4" />
                        Received: {new Date(notice.receivedDate).toLocaleDateString()}
                      </div>
                      {notice.dueDate && (
                        <div className="flex items-center gap-1 text-muted-foreground">
                          <Clock className="h-4 w-4" />
                          Due: {new Date(notice.dueDate).toLocaleDateString()}
                        </div>
                      )}
                      {notice.hasAnalysis && (
                        <div className="flex items-center gap-1 text-primary">
                          <Sparkles className="h-4 w-4" />
                          AI Analyzed
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex lg:flex-col gap-2" onClick={(e) => e.stopPropagation()}>
                    <Button variant="outline" size="sm" onClick={() => handleViewNotice(notice.id)}>
                      <Eye className="mr-2 h-4 w-4" />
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
