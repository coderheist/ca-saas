'use client';

// ===========================================
// GST Reconciliation Run Detail Page
// ===========================================
// View and manage a specific reconciliation run
// Upload files, execute, and view results
// ===========================================

import { useState, useEffect, useCallback, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import {
  FileSpreadsheet,
  Upload,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  XCircle,
  ArrowLeft,
  Building2,
  Calendar,
  FileText,
  Play,
  Download,
  AlertTriangle,
  CheckCircle,
  HelpCircle,
  FileX,
  File,
  Trash2,
  Eye,
} from 'lucide-react';

// ===========================================
// Types
// ===========================================

type ReconciliationStatus = 
  | 'CREATED' 
  | 'BOOKS_UPLOADED' 
  | 'GSTR2B_UPLOADED' 
  | 'READY_TO_RUN' 
  | 'RUNNING' 
  | 'COMPLETED' 
  | 'FAILED';

type ReconciliationBucket = 'MATCHED' | 'MISSING_IN_2B' | 'MISSING_IN_BOOKS' | 'AMOUNT_MISMATCH';

interface ReconciliationRun {
  id: string;
  clientId: string;
  period: string;
  status: ReconciliationStatus;
  booksFileName: string | null;
  gstr2bFileName: string | null;
  totalBooksInvoices: number | null;
  totalGstr2bInvoices: number | null;
  matchedCount: number | null;
  missingIn2bCount: number | null;
  missingInBooksCount: number | null;
  amountMismatchCount: number | null;
  booksItcAmount: number | null;
  gstr2bItcAmount: number | null;
  itcDifference: number | null;
  tolerancePercent: number;
  createdAt: string;
  executedAt: string | null;
  client?: {
    id: string;
    businessName: string;
    gstin: string;
  };
}

interface ReconciliationResult {
  id: string;
  bucket: ReconciliationBucket;
  booksInvoice: Invoice | null;
  gstr2bInvoice: Invoice | null;
  taxableDiff: number | null;
  taxDiff: number | null;
  diffPercent: number | null;
}

interface Invoice {
  id: string;
  gstin: string;
  vendorName: string | null;
  invoiceNumber: string;
  invoiceDate: string | null;
  taxableValue: number;
  igst: number;
  cgst: number;
  sgst: number;
  totalTax: number;
  rowNumber: number | null;
}

interface ItcImpact {
  safeITC: number;
  riskyITC: number;
  missedITC: number;
  reviewITC: number;
}

// ===========================================
// Status Badge Component
// ===========================================

function StatusBadge({ status }: { status: ReconciliationStatus }) {
  const config: Record<ReconciliationStatus, { color: string; icon: React.ElementType; label: string }> = {
    CREATED: { color: 'bg-gray-100 text-gray-800', icon: FileSpreadsheet, label: 'Created' },
    BOOKS_UPLOADED: { color: 'bg-blue-100 text-blue-800', icon: Upload, label: 'Books Uploaded' },
    GSTR2B_UPLOADED: { color: 'bg-blue-100 text-blue-800', icon: Upload, label: 'GSTR-2B Uploaded' },
    READY_TO_RUN: { color: 'bg-yellow-100 text-yellow-800', icon: Play, label: 'Ready to Run' },
    RUNNING: { color: 'bg-purple-100 text-purple-800', icon: RefreshCw, label: 'Running' },
    COMPLETED: { color: 'bg-green-100 text-green-800', icon: CheckCircle2, label: 'Completed' },
    FAILED: { color: 'bg-red-100 text-red-800', icon: XCircle, label: 'Failed' },
  };

  const { color, icon: Icon, label } = config[status];

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${color}`}>
      <Icon className={`h-3 w-3 ${status === 'RUNNING' ? 'animate-spin' : ''}`} />
      {label}
    </span>
  );
}

// ===========================================
// Format Helpers
// ===========================================

function formatCurrency(amount: number | null): string {
  if (amount === null) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(date: string | null): string {
  if (!date) return '—';
  return new Date(date).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatPeriod(period: string): string {
  const [year, month] = period.split('-');
  const date = new Date(parseInt(year), parseInt(month) - 1);
  return date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

// ===========================================
// File Upload Component
// ===========================================

interface FileUploadProps {
  label: string;
  description: string;
  fileName: string | null;
  invoiceCount: number | null;
  onUpload: (file: File) => Promise<void>;
  uploading: boolean;
  disabled?: boolean;
  icon: React.ElementType;
}

function FileUpload({ 
  label, 
  description, 
  fileName, 
  invoiceCount, 
  onUpload, 
  uploading, 
  disabled,
  icon: Icon 
}: FileUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await onUpload(file);
    }
    // Reset input
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  return (
    <Card className={fileName ? 'border-green-200 bg-green-50/50 dark:bg-green-950/20' : ''}>
      <CardContent className="py-6">
        <div className="flex items-start gap-4">
          <div className={`h-12 w-12 rounded-lg flex items-center justify-center ${
            fileName ? 'bg-green-100 text-green-600' : 'bg-muted'
          }`}>
            {fileName ? <CheckCircle className="h-6 w-6" /> : <Icon className="h-6 w-6" />}
          </div>
          <div className="flex-1">
            <h3 className="font-semibold">{label}</h3>
            <p className="text-sm text-muted-foreground mb-3">{description}</p>
            {fileName ? (
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 text-sm">
                  <File className="h-4 w-4" />
                  <span className="font-medium">{fileName}</span>
                  {invoiceCount !== null && (
                    <span className="text-muted-foreground">
                      ({invoiceCount} invoices)
                    </span>
                  )}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => inputRef.current?.click()}
                  disabled={uploading || disabled}
                >
                  <RefreshCw className="mr-2 h-3 w-3" />
                  Re-upload
                </Button>
              </div>
            ) : (
              <Button
                variant="outline"
                onClick={() => inputRef.current?.click()}
                disabled={uploading || disabled}
              >
                {uploading ? (
                  <>
                    <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                    Uploading...
                  </>
                ) : (
                  <>
                    <Upload className="mr-2 h-4 w-4" />
                    Upload File
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          accept=".csv,.xlsx,.xls"
          onChange={handleFileSelect}
        />
      </CardContent>
    </Card>
  );
}

// ===========================================
// Bucket Card Component
// ===========================================

interface BucketCardProps {
  title: string;
  count: number | null;
  itcAmount: number;
  icon: React.ElementType;
  color: string;
  description: string;
  onClick: () => void;
  active?: boolean;
}

function BucketCard({ title, count, itcAmount, icon: Icon, color, description, onClick, active }: BucketCardProps) {
  return (
    <Card 
      className={`cursor-pointer transition-all hover:shadow-md ${active ? 'ring-2 ring-primary' : ''}`}
      onClick={onClick}
    >
      <CardContent className="py-4">
        <div className="flex items-start justify-between">
          <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${color}`}>
            <Icon className="h-5 w-5" />
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold">{count ?? '—'}</div>
            <div className="text-xs text-muted-foreground">invoices</div>
          </div>
        </div>
        <div className="mt-3">
          <div className="font-medium text-sm">{title}</div>
          <div className="text-xs text-muted-foreground">{description}</div>
          <div className="text-sm font-medium mt-1">{formatCurrency(itcAmount)}</div>
        </div>
      </CardContent>
    </Card>
  );
}

// ===========================================
// Main Component
// ===========================================

export default function ReconciliationRunPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const params = useParams();
  const { toast } = useToast();
  const runId = params.runId as string;

  const [loading, setLoading] = useState(true);
  const [run, setRun] = useState<ReconciliationRun | null>(null);
  const [itcImpact, setItcImpact] = useState<ItcImpact | null>(null);
  const [results, setResults] = useState<ReconciliationResult[]>([]);
  const [selectedBucket, setSelectedBucket] = useState<ReconciliationBucket | null>(null);
  const [uploadingBooks, setUploadingBooks] = useState(false);
  const [uploadingGstr2b, setUploadingGstr2b] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Fetch run details
  const fetchRun = useCallback(async () => {
    try {
      const response = await fetch(`/api/reconciliation/summary/${runId}`);
      if (response.ok) {
        const data = await response.json();
        setRun(data.data?.summary || null);
        setItcImpact(data.data?.itcImpact || null);
      } else {
        toast({
          title: 'Error',
          description: 'Failed to load reconciliation run',
          variant: 'destructive',
        });
        router.push('/dashboard/gst-reconciliation');
      }
    } catch (error) {
      console.error('Failed to fetch run:', error);
    } finally {
      setLoading(false);
    }
  }, [runId, toast, router]);

  // Fetch results for a bucket
  const fetchResults = useCallback(async (bucket?: ReconciliationBucket) => {
    try {
      const url = bucket 
        ? `/api/reconciliation/results/${runId}?bucket=${bucket}`
        : `/api/reconciliation/results/${runId}`;
      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
        setResults(data.data?.results || []);
      }
    } catch (error) {
      console.error('Failed to fetch results:', error);
    }
  }, [runId]);

  useEffect(() => {
    if (runId) {
      fetchRun();
    }
  }, [runId, fetchRun]);

  useEffect(() => {
    if (run?.status === 'COMPLETED') {
      fetchResults(selectedBucket || undefined);
    }
  }, [run?.status, selectedBucket, fetchResults]);

  // Upload books file
  const handleUploadBooks = async (file: File) => {
    setUploadingBooks(true);
    try {
      const formData = new FormData();
      formData.append('runId', runId);
      formData.append('file', file);

      const response = await fetch('/api/reconciliation/upload-books', {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        const data = await response.json();
        toast({
          title: 'Upload Successful',
          description: data.data?.message || 'Purchase register uploaded',
        });
        fetchRun();
      } else {
        const error = await response.json();
        toast({
          title: 'Upload Failed',
          description: error.error || 'Failed to upload file',
          variant: 'destructive',
        });
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Something went wrong',
        variant: 'destructive',
      });
    } finally {
      setUploadingBooks(false);
    }
  };

  // Upload GSTR-2B file
  const handleUploadGstr2b = async (file: File) => {
    setUploadingGstr2b(true);
    try {
      const formData = new FormData();
      formData.append('runId', runId);
      formData.append('file', file);

      const response = await fetch('/api/reconciliation/upload-2b', {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        const data = await response.json();
        toast({
          title: 'Upload Successful',
          description: data.data?.message || 'GSTR-2B uploaded',
        });
        fetchRun();
      } else {
        const error = await response.json();
        toast({
          title: 'Upload Failed',
          description: error.error || 'Failed to upload file',
          variant: 'destructive',
        });
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Something went wrong',
        variant: 'destructive',
      });
    } finally {
      setUploadingGstr2b(false);
    }
  };

  // Execute reconciliation
  const handleExecute = async () => {
    setExecuting(true);
    try {
      const response = await fetch('/api/reconciliation/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runId }),
      });

      if (response.ok) {
        toast({
          title: 'Reconciliation Complete',
          description: 'Results are ready to view',
        });
        fetchRun();
      } else {
        const error = await response.json();
        toast({
          title: 'Execution Failed',
          description: error.error || 'Failed to execute reconciliation',
          variant: 'destructive',
        });
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Something went wrong',
        variant: 'destructive',
      });
    } finally {
      setExecuting(false);
    }
  };

  // Delete reconciliation run
  const handleDelete = async () => {
    setDeleting(true);
    try {
      const response = await fetch(`/api/reconciliation/${runId}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        toast({
          title: 'Deleted',
          description: 'Reconciliation run has been deleted',
        });
        router.push('/dashboard/gst-reconciliation');
      } else {
        const error = await response.json();
        toast({
          title: 'Delete Failed',
          description: error.error || 'Failed to delete reconciliation run',
          variant: 'destructive',
        });
        setShowDeleteConfirm(false);
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Something went wrong',
        variant: 'destructive',
      });
      setShowDeleteConfirm(false);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!run) {
    return (
      <div className="text-center py-12">
        <FileX className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
        <h2 className="text-xl font-semibold">Run not found</h2>
        <Button className="mt-4" onClick={() => router.push('/dashboard/gst-reconciliation')}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Reconciliation
        </Button>
      </div>
    );
  }

  const isReadyToRun = run.status === 'READY_TO_RUN';
  const isCompleted = run.status === 'COMPLETED';
  const isRunning = run.status === 'RUNNING';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <Button
            variant="ghost"
            size="sm"
            className="mb-2"
            onClick={() => router.push('/dashboard/gst-reconciliation')}
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>
          <h1 className="text-3xl font-bold">{run.client?.businessName || 'Reconciliation'}</h1>
          <div className="flex items-center gap-3 mt-1 text-muted-foreground">
            <span>{run.client?.gstin}</span>
            <span>•</span>
            <span>{formatPeriod(run.period)}</span>
            <span>•</span>
            <StatusBadge status={run.status} />
          </div>
        </div>
        {isReadyToRun && (
          <Button onClick={handleExecute} disabled={executing} size="lg">
            {executing ? (
              <>
                <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                Running...
              </>
            ) : (
              <>
                <Play className="mr-2 h-4 w-4" />
                Run Reconciliation
              </>
            )}
          </Button>
        )}
        {!isRunning && (
          <Button
            variant="outline"
            className="text-red-600 border-red-200 hover:bg-red-50"
            onClick={() => setShowDeleteConfirm(true)}
          >
            <Trash2 className="mr-2 h-4 w-4" />
            Delete
          </Button>
        )}
      </div>

      {/* File Upload Section - Show when not completed */}
      {!isCompleted && (
        <div className="grid gap-4 md:grid-cols-2">
          <FileUpload
            label="Purchase Register (Books)"
            description="Upload your purchase register in CSV or Excel format"
            fileName={run.booksFileName}
            invoiceCount={run.totalBooksInvoices}
            onUpload={handleUploadBooks}
            uploading={uploadingBooks}
            disabled={isRunning}
            icon={FileSpreadsheet}
          />
          <FileUpload
            label="GSTR-2B Data"
            description="Upload GSTR-2B from GST portal in CSV or Excel format"
            fileName={run.gstr2bFileName}
            invoiceCount={run.totalGstr2bInvoices}
            onUpload={handleUploadGstr2b}
            uploading={uploadingGstr2b}
            disabled={isRunning}
            icon={FileText}
          />
        </div>
      )}

      {/* Results Section - Show when completed */}
      {isCompleted && (
        <>
          {/* ITC Summary */}
          <Card className="bg-gradient-to-r from-green-50 to-blue-50 dark:from-green-950/20 dark:to-blue-950/20">
            <CardHeader>
              <CardTitle>ITC Summary</CardTitle>
              <CardDescription>Input Tax Credit impact analysis</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-6 md:grid-cols-4">
                <div>
                  <div className="text-sm text-muted-foreground">Books ITC</div>
                  <div className="text-2xl font-bold">{formatCurrency(run.booksItcAmount)}</div>
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">GSTR-2B ITC</div>
                  <div className="text-2xl font-bold">{formatCurrency(run.gstr2bItcAmount)}</div>
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">Difference</div>
                  <div className={`text-2xl font-bold ${
                    (run.itcDifference || 0) > 0 ? 'text-green-600' : 
                    (run.itcDifference || 0) < 0 ? 'text-red-600' : ''
                  }`}>
                    {formatCurrency(run.itcDifference)}
                  </div>
                </div>
                <div>
                  <div className="text-sm text-muted-foreground">Tolerance</div>
                  <div className="text-2xl font-bold">{run.tolerancePercent}%</div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Bucket Cards */}
          <div className="grid gap-4 md:grid-cols-4">
            <BucketCard
              title="Matched"
              count={run.matchedCount}
              itcAmount={itcImpact?.safeITC || 0}
              icon={CheckCircle2}
              color="bg-green-100 text-green-600"
              description="Safe to claim ITC"
              onClick={() => setSelectedBucket('MATCHED')}
              active={selectedBucket === 'MATCHED'}
            />
            <BucketCard
              title="Missing in GSTR-2B"
              count={run.missingIn2bCount}
              itcAmount={itcImpact?.riskyITC || 0}
              icon={AlertTriangle}
              color="bg-red-100 text-red-600"
              description="ITC at risk - follow up"
              onClick={() => setSelectedBucket('MISSING_IN_2B')}
              active={selectedBucket === 'MISSING_IN_2B'}
            />
            <BucketCard
              title="Missing in Books"
              count={run.missingInBooksCount}
              itcAmount={itcImpact?.missedITC || 0}
              icon={FileX}
              color="bg-orange-100 text-orange-600"
              description="Potential missed ITC"
              onClick={() => setSelectedBucket('MISSING_IN_BOOKS')}
              active={selectedBucket === 'MISSING_IN_BOOKS'}
            />
            <BucketCard
              title="Amount Mismatch"
              count={run.amountMismatchCount}
              itcAmount={itcImpact?.reviewITC || 0}
              icon={HelpCircle}
              color="bg-yellow-100 text-yellow-600"
              description="Review required"
              onClick={() => setSelectedBucket('AMOUNT_MISMATCH')}
              active={selectedBucket === 'AMOUNT_MISMATCH'}
            />
          </div>

          {/* Results Table */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>
                    {selectedBucket ? `${selectedBucket.replace(/_/g, ' ')} Invoices` : 'All Results'}
                  </CardTitle>
                  <CardDescription>
                    {results.length} invoices
                  </CardDescription>
                </div>
                {selectedBucket && (
                  <Button variant="outline" size="sm" onClick={() => setSelectedBucket(null)}>
                    Show All
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-3 px-2 font-medium">GSTIN</th>
                      <th className="text-left py-3 px-2 font-medium">Invoice</th>
                      <th className="text-left py-3 px-2 font-medium">Date</th>
                      <th className="text-right py-3 px-2 font-medium">Books Tax</th>
                      <th className="text-right py-3 px-2 font-medium">2B Tax</th>
                      <th className="text-right py-3 px-2 font-medium">Diff</th>
                      <th className="text-left py-3 px-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="text-center py-8 text-muted-foreground">
                          No results to display
                        </td>
                      </tr>
                    ) : (
                      results.slice(0, 50).map((result) => (
                        <tr key={result.id} className="border-b hover:bg-muted/50">
                          <td className="py-3 px-2 font-mono text-xs">
                            {result.booksInvoice?.gstin || result.gstr2bInvoice?.gstin || '—'}
                          </td>
                          <td className="py-3 px-2">
                            {result.booksInvoice?.invoiceNumber || result.gstr2bInvoice?.invoiceNumber || '—'}
                          </td>
                          <td className="py-3 px-2">
                            {formatDate(result.booksInvoice?.invoiceDate || result.gstr2bInvoice?.invoiceDate || null)}
                          </td>
                          <td className="py-3 px-2 text-right">
                            {result.booksInvoice ? formatCurrency(result.booksInvoice.totalTax) : '—'}
                          </td>
                          <td className="py-3 px-2 text-right">
                            {result.gstr2bInvoice ? formatCurrency(result.gstr2bInvoice.totalTax) : '—'}
                          </td>
                          <td className={`py-3 px-2 text-right ${
                            (result.taxDiff || 0) !== 0 ? 'text-red-600 font-medium' : ''
                          }`}>
                            {result.taxDiff !== null ? formatCurrency(result.taxDiff) : '—'}
                          </td>
                          <td className="py-3 px-2">
                            <StatusBucketBadge bucket={result.bucket} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                {results.length > 50 && (
                  <div className="text-center py-4 text-sm text-muted-foreground">
                    Showing first 50 of {results.length} results
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {/* Running State */}
      {isRunning && (
        <Card>
          <CardContent className="py-12 text-center">
            <RefreshCw className="h-12 w-12 mx-auto mb-4 animate-spin text-primary" />
            <h3 className="text-lg font-semibold">Reconciliation in Progress</h3>
            <p className="text-muted-foreground">
              Matching invoices from both files. This may take a moment...
            </p>
          </CardContent>
        </Card>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6">
            <h2 className="text-lg font-semibold text-red-600 mb-2">Delete Reconciliation Run</h2>
            <p className="text-gray-600 mb-4">
              Are you sure you want to delete this reconciliation run for{' '}
              <strong>{run.client?.businessName}</strong> ({formatPeriod(run.period)})?
              This will also delete all uploaded files and results. This action cannot be undone.
            </p>
            <div className="flex gap-2 justify-end">
              <Button
                variant="outline"
                onClick={() => setShowDeleteConfirm(false)}
                disabled={deleting}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleDelete}
                disabled={deleting}
              >
                {deleting ? (
                  <>
                    <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  'Delete Run'
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ===========================================
// Bucket Badge Component
// ===========================================

function StatusBucketBadge({ bucket }: { bucket: ReconciliationBucket }) {
  const config: Record<ReconciliationBucket, { color: string; label: string }> = {
    MATCHED: { color: 'bg-green-100 text-green-800', label: 'Matched' },
    MISSING_IN_2B: { color: 'bg-red-100 text-red-800', label: 'Missing in 2B' },
    MISSING_IN_BOOKS: { color: 'bg-orange-100 text-orange-800', label: 'Missing in Books' },
    AMOUNT_MISMATCH: { color: 'bg-yellow-100 text-yellow-800', label: 'Mismatch' },
  };

  const { color, label } = config[bucket];

  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${color}`}>
      {label}
    </span>
  );
}
