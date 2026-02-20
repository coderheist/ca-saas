'use client';

import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import {
  CheckCircle2,
  XCircle,
  AlertCircle,
  Loader2,
  Download,
  Users,
  FileSpreadsheet,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface ImportPreviewDialogProps {
  jobId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onComplete: () => void;
}

interface InvalidRow {
  rowNumber: number;
  errors: Array<{
    column: string | null;
    code: string;
    message: string;
  }>;
  rawData: Record<string, unknown>;
}

interface PreviewData {
  jobId: string;
  importType: string;
  fileName: string;
  totalRows: number;
  validCount: number;
  invalidCount: number;
  warningCount: number;
  validSample: Array<Record<string, unknown>>;
  invalidRows: InvalidRow[];
  warnings: string[];
  canProceed: boolean;
}

interface ProcessResult {
  status: string;
  totalProcessed: number;
  successCount: number;
  failureCount: number;
  skippedCount: number;
}

export function ImportPreviewDialog({
  jobId,
  open,
  onOpenChange,
  onComplete,
}: ImportPreviewDialogProps) {
  const { toast } = useToast();
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState<ProcessResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(true);
  const [showSample, setShowSample] = useState(false);

  useEffect(() => {
    if (open && jobId) {
      fetchPreview();
    }
  }, [open, jobId]);

  const fetchPreview = async () => {
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch(`/api/imports/${jobId}/preview`, {
        method: 'POST',
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error?.message || 'Failed to validate import');
      }

      setPreview(data.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Validation failed');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async () => {
    setProcessing(true);
    setError(null);

    try {
      const res = await fetch(`/api/imports/${jobId}/confirm`, {
        method: 'POST',
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error?.message || 'Import failed');
      }

      setResult(data.data);

      toast({
        title: 'Import complete',
        description: `${data.data.successCount} records imported successfully`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setProcessing(false);
    }
  };

  const handleClose = () => {
    if (!processing) {
      onOpenChange(false);
      if (result) {
        onComplete();
      }
    }
  };

  const handleDownloadErrors = () => {
    window.open(`/api/imports/${jobId}/errors`, '_blank');
  };

  const renderContent = () => {
    if (loading) {
      return (
        <div className="space-y-4 py-4">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      );
    }

    if (error && !preview) {
      return (
        <div className="flex flex-col items-center py-8 text-center">
          <AlertCircle className="h-12 w-12 text-red-500 mb-4" />
          <p className="text-red-600 font-medium">{error}</p>
          <Button variant="outline" className="mt-4" onClick={fetchPreview}>
            Retry
          </Button>
        </div>
      );
    }

    if (result) {
      const isSuccess = result.status === 'COMPLETED';
      const isPartial = result.status === 'PARTIALLY_COMPLETED';

      return (
        <div className="space-y-6 py-4">
          <div className="flex flex-col items-center text-center">
            {isSuccess ? (
              <CheckCircle2 className="h-16 w-16 text-emerald-500 mb-4" />
            ) : isPartial ? (
              <AlertCircle className="h-16 w-16 text-amber-500 mb-4" />
            ) : (
              <XCircle className="h-16 w-16 text-red-500 mb-4" />
            )}

            <h3 className="text-lg font-semibold text-slate-900">
              {isSuccess
                ? 'Import Completed Successfully'
                : isPartial
                ? 'Import Partially Completed'
                : 'Import Failed'}
            </h3>

            <div className="flex items-center gap-4 mt-4 text-sm">
              <div className="text-center">
                <p className="text-2xl font-bold text-emerald-600">{result.successCount}</p>
                <p className="text-slate-500">Imported</p>
              </div>
              {result.failureCount > 0 && (
                <div className="text-center">
                  <p className="text-2xl font-bold text-red-600">{result.failureCount}</p>
                  <p className="text-slate-500">Failed</p>
                </div>
              )}
              {result.skippedCount > 0 && (
                <div className="text-center">
                  <p className="text-2xl font-bold text-amber-600">{result.skippedCount}</p>
                  <p className="text-slate-500">Skipped</p>
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-center gap-3">
            {result.failureCount > 0 && (
              <Button variant="outline" onClick={handleDownloadErrors}>
                <Download className="h-4 w-4 mr-2" />
                Download Error Report
              </Button>
            )}
            <Button onClick={handleClose}>Done</Button>
          </div>
        </div>
      );
    }

    if (!preview) return null;

    const TypeIcon = preview.importType === 'CLIENT_BULK_IMPORT' ? Users : FileSpreadsheet;

    return (
      <div className="space-y-4 py-4">
        {/* Summary */}
        <div className="flex items-center justify-between p-4 rounded-lg bg-slate-50">
          <div className="flex items-center gap-3">
            <TypeIcon className="h-6 w-6 text-slate-600" />
            <div>
              <p className="font-medium text-slate-900">{preview.fileName}</p>
              <p className="text-sm text-slate-500">{preview.totalRows} total rows</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-center">
              <p className="text-lg font-bold text-emerald-600">{preview.validCount}</p>
              <p className="text-xs text-slate-500">Valid</p>
            </div>
            <div className="text-center">
              <p className="text-lg font-bold text-red-600">{preview.invalidCount}</p>
              <p className="text-xs text-slate-500">Invalid</p>
            </div>
          </div>
        </div>

        {/* Can't proceed warning */}
        {!preview.canProceed && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 text-red-700">
            <XCircle className="h-5 w-5 shrink-0" />
            <p className="text-sm">
              No valid rows found. Please fix the errors and try again.
            </p>
          </div>
        )}

        {/* Invalid Rows */}
        {preview.invalidRows.length > 0 && (
          <div className="border rounded-lg overflow-hidden">
            <button
              className="w-full flex items-center justify-between p-3 bg-red-50 hover:bg-red-100 transition-colors"
              onClick={() => setShowErrors(!showErrors)}
            >
              <div className="flex items-center gap-2">
                <XCircle className="h-5 w-5 text-red-600" />
                <span className="font-medium text-red-900">
                  {preview.invalidRows.length} rows with errors
                </span>
              </div>
              {showErrors ? (
                <ChevronUp className="h-5 w-5 text-red-600" />
              ) : (
                <ChevronDown className="h-5 w-5 text-red-600" />
              )}
            </button>

            {showErrors && (
              <div className="max-h-60 overflow-y-auto">
                {preview.invalidRows.slice(0, 20).map((row) => (
                  <div key={row.rowNumber} className="p-3 border-t border-red-100 bg-white">
                    <p className="text-sm font-medium text-slate-700">
                      Row {row.rowNumber}
                    </p>
                    <ul className="mt-1 space-y-1">
                      {row.errors.map((err, i) => (
                        <li key={i} className="text-sm text-red-600 flex items-start gap-1">
                          <span className="shrink-0">•</span>
                          <span>
                            {err.column && <strong>{err.column}:</strong>} {err.message}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                {preview.invalidRows.length > 20 && (
                  <div className="p-3 border-t border-red-100 bg-red-50 text-center">
                    <p className="text-sm text-red-700">
                      ... and {preview.invalidRows.length - 20} more rows with errors
                    </p>
                    <Button
                      variant="link"
                      size="sm"
                      className="text-red-700"
                      onClick={handleDownloadErrors}
                    >
                      <Download className="h-4 w-4 mr-1" />
                      Download full error report
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Valid Sample */}
        {preview.validSample.length > 0 && (
          <div className="border rounded-lg overflow-hidden">
            <button
              className="w-full flex items-center justify-between p-3 bg-emerald-50 hover:bg-emerald-100 transition-colors"
              onClick={() => setShowSample(!showSample)}
            >
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <span className="font-medium text-emerald-900">
                  Preview: First {preview.validSample.length} valid rows
                </span>
              </div>
              {showSample ? (
                <ChevronUp className="h-5 w-5 text-emerald-600" />
              ) : (
                <ChevronDown className="h-5 w-5 text-emerald-600" />
              )}
            </button>

            {showSample && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      {Object.keys(preview.validSample[0]).map((key) => (
                        <th key={key} className="px-3 py-2 text-left font-medium text-slate-600">
                          {key}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.validSample.map((row, i) => (
                      <tr key={i} className="border-t">
                        {Object.values(row).map((value, j) => (
                          <td key={j} className="px-3 py-2 text-slate-700 whitespace-nowrap">
                            {String(value ?? '-')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Warnings */}
        {preview.warnings.length > 0 && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
            <div className="flex items-center gap-2 mb-2">
              <AlertCircle className="h-5 w-5 text-amber-600" />
              <span className="font-medium text-amber-900">Warnings</span>
            </div>
            <ul className="space-y-1">
              {preview.warnings.map((warning, i) => (
                <li key={i} className="text-sm text-amber-700">
                  • {warning}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Error message */}
        {error && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 text-red-700">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <p className="text-sm">{error}</p>
          </div>
        )}

        {/* Actions */}
        <div className="flex justify-between items-center pt-2">
          <p className="text-sm text-slate-500">
            {preview.validCount > 0 && (
              <>
                {preview.validCount} valid {preview.validCount === 1 ? 'row' : 'rows'} will be imported
                {preview.invalidCount > 0 && `, ${preview.invalidCount} will be skipped`}
              </>
            )}
          </p>
          <div className="flex gap-3">
            <Button variant="outline" onClick={handleClose} disabled={processing}>
              Cancel
            </Button>
            <Button
              onClick={handleConfirm}
              disabled={!preview.canProceed || processing}
            >
              {processing ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Importing...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 mr-2" />
                  Confirm Import ({preview.validCount})
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {result ? 'Import Result' : 'Review Import'}
          </DialogTitle>
          <DialogDescription>
            {result
              ? 'Your import has been processed'
              : 'Review the validation results before importing'}
          </DialogDescription>
        </DialogHeader>

        {renderContent()}
      </DialogContent>
    </Dialog>
  );
}
