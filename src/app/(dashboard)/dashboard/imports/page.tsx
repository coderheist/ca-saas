'use client';

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import {
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  Download,
  RefreshCw,
  ArrowRight,
  Users,
  FileCheck,
} from 'lucide-react';
import { ImportUploadDialog } from './components/import-upload-dialog';
import { ImportPreviewDialog } from './components/import-preview-dialog';

// Types
interface ImportJob {
  id: string;
  importType: 'CLIENT_BULK_IMPORT' | 'COMPLIANCE_STATUS_UPDATE';
  originalFileName: string;
  status: string;
  totalRows: number;
  validRows: number;
  failedRows: number;
  uploadedAt: string;
  completedAt: string | null;
  uploadedBy: {
    name: string | null;
  };
}

const statusConfig: Record<string, { bg: string; text: string; icon: typeof Clock }> = {
  UPLOADED: { bg: 'bg-blue-50', text: 'text-blue-700', icon: Clock },
  VALIDATING: { bg: 'bg-amber-50', text: 'text-amber-700', icon: RefreshCw },
  PREVIEW_READY: { bg: 'bg-indigo-50', text: 'text-indigo-700', icon: FileCheck },
  PROCESSING: { bg: 'bg-amber-50', text: 'text-amber-700', icon: RefreshCw },
  COMPLETED: { bg: 'bg-emerald-50', text: 'text-emerald-700', icon: CheckCircle2 },
  PARTIALLY_COMPLETED: { bg: 'bg-amber-50', text: 'text-amber-700', icon: AlertCircle },
  FAILED: { bg: 'bg-red-50', text: 'text-red-700', icon: XCircle },
  CANCELLED: { bg: 'bg-slate-100', text: 'text-slate-600', icon: XCircle },
};

const typeLabels: Record<string, { label: string; icon: typeof Users }> = {
  CLIENT_BULK_IMPORT: { label: 'Client Import', icon: Users },
  COMPLIANCE_STATUS_UPDATE: { label: 'Status Update', icon: FileSpreadsheet },
};

export default function ImportsPage() {
  const { toast } = useToast();
  const [jobs, setJobs] = useState<ImportJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [previewJobId, setPreviewJobId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchJobs = useCallback(async (showRefreshing = false) => {
    if (showRefreshing) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/imports?limit=50');
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error?.message || 'Failed to fetch imports');
      }

      const data = await res.json();
      setJobs(data.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch imports');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const handleUploadComplete = (jobId: string) => {
    setUploadDialogOpen(false);
    setPreviewJobId(jobId);
    fetchJobs(true);
  };

  const handlePreviewComplete = () => {
    setPreviewJobId(null);
    fetchJobs(true);
  };

  const handleCancelJob = async (jobId: string) => {
    try {
      const res = await fetch(`/api/imports/${jobId}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error?.message || 'Failed to cancel import');
      }
      toast({ title: 'Import cancelled' });
      fetchJobs(true);
    } catch (err) {
      toast({
        title: 'Error',
        description: err instanceof Error ? err.message : 'Failed to cancel',
        variant: 'destructive',
      });
    }
  };

  const handleDownloadErrors = (jobId: string) => {
    window.open(`/api/imports/${jobId}/errors`, '_blank');
  };

  const handleDownloadTemplate = (type: string) => {
    const typePath = type.toLowerCase().replace(/_/g, '-');
    window.open(`/api/imports/templates/${typePath}`, '_blank');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Bulk Import</h1>
          <p className="text-sm text-slate-500 mt-1">
            Import clients and update compliance status in bulk using Excel files
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchJobs(true)}
            disabled={refreshing}
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button onClick={() => setUploadDialogOpen(true)}>
            <Upload className="h-4 w-4 mr-2" />
            New Import
          </Button>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => setUploadDialogOpen(true)}>
          <CardContent className="flex items-center gap-4 py-6">
            <div className="p-3 rounded-lg bg-blue-50">
              <Users className="h-6 w-6 text-blue-600" />
            </div>
            <div className="flex-1">
              <h3 className="font-medium text-slate-900">Import Clients</h3>
              <p className="text-sm text-slate-500">Bulk add new clients from Excel</p>
            </div>
            <ArrowRight className="h-5 w-5 text-slate-400" />
          </CardContent>
        </Card>

        <Card className="cursor-pointer hover:shadow-md transition-shadow" onClick={() => setUploadDialogOpen(true)}>
          <CardContent className="flex items-center gap-4 py-6">
            <div className="p-3 rounded-lg bg-emerald-50">
              <FileSpreadsheet className="h-6 w-6 text-emerald-600" />
            </div>
            <div className="flex-1">
              <h3 className="font-medium text-slate-900">Update Compliance Status</h3>
              <p className="text-sm text-slate-500">Bulk update GST return filings</p>
            </div>
            <ArrowRight className="h-5 w-5 text-slate-400" />
          </CardContent>
        </Card>
      </div>

      {/* Templates */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium text-slate-700">Download Templates</CardTitle>
        </CardHeader>
        <CardContent className="flex gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleDownloadTemplate('CLIENT_BULK_IMPORT')}
          >
            <Download className="h-4 w-4 mr-2" />
            Client Import Template
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => handleDownloadTemplate('COMPLIANCE_STATUS_UPDATE')}
          >
            <Download className="h-4 w-4 mr-2" />
            Compliance Update Template
          </Button>
        </CardContent>
      </Card>

      {/* Import History */}
      <Card>
        <CardHeader>
          <CardTitle>Import History</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-4">
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : error ? (
            <div className="text-center py-8 text-red-600">
              <AlertCircle className="h-8 w-8 mx-auto mb-2" />
              <p>{error}</p>
            </div>
          ) : jobs.length === 0 ? (
            <div className="text-center py-12">
              <FileSpreadsheet className="h-12 w-12 mx-auto text-slate-300 mb-3" />
              <p className="text-slate-500">No imports yet</p>
              <p className="text-sm text-slate-400">Upload an Excel file to get started</p>
            </div>
          ) : (
            <div className="space-y-3">
              {jobs.map((job) => {
                const status = statusConfig[job.status] || statusConfig.UPLOADED;
                const type = typeLabels[job.importType] || typeLabels.CLIENT_BULK_IMPORT;
                const StatusIcon = status.icon;
                const TypeIcon = type.icon;

                return (
                  <div
                    key={job.id}
                    className="flex items-center gap-4 p-4 rounded-lg border border-slate-200 hover:border-slate-300 transition-colors"
                  >
                    <div className={`p-2 rounded-lg ${status.bg}`}>
                      <StatusIcon className={`h-5 w-5 ${status.text}`} />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-slate-900 truncate">
                          {job.originalFileName}
                        </span>
                        <Badge variant="outline" className="shrink-0">
                          <TypeIcon className="h-3 w-3 mr-1" />
                          {type.label}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-sm text-slate-500">
                        <span>{job.totalRows} rows</span>
                        {job.status !== 'UPLOADED' && (
                          <>
                            <span className="text-emerald-600">{job.validRows} valid</span>
                            {job.failedRows > 0 && (
                              <span className="text-red-600">{job.failedRows} failed</span>
                            )}
                          </>
                        )}
                        <span>•</span>
                        <span>
                          {new Date(job.uploadedAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {job.uploadedBy?.name && (
                          <>
                            <span>•</span>
                            <span>by {job.uploadedBy.name}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {job.status === 'UPLOADED' && (
                        <Button
                          size="sm"
                          onClick={() => setPreviewJobId(job.id)}
                        >
                          Validate
                        </Button>
                      )}
                      {job.status === 'PREVIEW_READY' && (
                        <Button
                          size="sm"
                          onClick={() => setPreviewJobId(job.id)}
                        >
                          Review & Import
                        </Button>
                      )}
                      {job.failedRows > 0 && ['COMPLETED', 'PARTIALLY_COMPLETED', 'PREVIEW_READY'].includes(job.status) && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDownloadErrors(job.id)}
                        >
                          <Download className="h-4 w-4 mr-1" />
                          Errors
                        </Button>
                      )}
                      {['UPLOADED', 'PREVIEW_READY'].includes(job.status) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-slate-500 hover:text-red-600"
                          onClick={() => handleCancelJob(job.id)}
                        >
                          Cancel
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dialogs */}
      <ImportUploadDialog
        open={uploadDialogOpen}
        onOpenChange={setUploadDialogOpen}
        onUploadComplete={handleUploadComplete}
      />

      {previewJobId && (
        <ImportPreviewDialog
          jobId={previewJobId}
          open={!!previewJobId}
          onOpenChange={(open: boolean) => !open && setPreviewJobId(null)}
          onComplete={handlePreviewComplete}
        />
      )}
    </div>
  );
}
