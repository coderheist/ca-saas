'use client';

import { useState, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import {
  Upload,
  FileSpreadsheet,
  Users,
  Loader2,
  X,
  AlertCircle,
} from 'lucide-react';

interface ImportUploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUploadComplete: (jobId: string) => void;
}

type ImportType = 'CLIENT_BULK_IMPORT' | 'COMPLIANCE_STATUS_UPDATE';

export function ImportUploadDialog({
  open,
  onOpenChange,
  onUploadComplete,
}: ImportUploadDialogProps) {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedType, setSelectedType] = useState<ImportType | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const resetState = () => {
    setSelectedType(null);
    setSelectedFile(null);
    setError(null);
    setUploading(false);
  };

  const handleClose = () => {
    if (!uploading) {
      resetState();
      onOpenChange(false);
    }
  };

  const handleTypeSelect = (type: ImportType) => {
    setSelectedType(type);
    setSelectedFile(null);
    setError(null);
  };

  const handleFileSelect = (file: File) => {
    setError(null);

    // Validate extension
    const validExtensions = ['.xlsx', '.xls', '.csv'];
    const ext = file.name.toLowerCase().slice(file.name.lastIndexOf('.'));
    if (!validExtensions.includes(ext)) {
      setError(`Invalid file type. Please upload ${validExtensions.join(', ')} files.`);
      return;
    }

    // Validate size (10MB)
    if (file.size > 10 * 1024 * 1024) {
      setError('File size exceeds 10MB limit.');
      return;
    }

    setSelectedFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);

    const file = e.dataTransfer.files[0];
    if (file) {
      handleFileSelect(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const handleUpload = async () => {
    if (!selectedFile || !selectedType) return;

    setUploading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('importType', selectedType);

      const res = await fetch('/api/imports', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error?.message || 'Upload failed');
      }

      toast({
        title: 'File uploaded',
        description: `${data.data.totalRows} rows ready for validation`,
      });

      resetState();
      onUploadComplete(data.data.jobId);

    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New Import</DialogTitle>
          <DialogDescription>
            Choose what you want to import and upload your Excel file
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Step 1: Select import type */}
          {!selectedType && (
            <div className="space-y-3">
              <p className="text-sm font-medium text-slate-700">What do you want to import?</p>
              <div className="grid grid-cols-1 gap-3">
                <button
                  className="flex items-center gap-4 p-4 rounded-lg border-2 border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 transition-colors text-left"
                  onClick={() => handleTypeSelect('CLIENT_BULK_IMPORT')}
                >
                  <div className="p-2 rounded-lg bg-blue-100">
                    <Users className="h-5 w-5 text-blue-600" />
                  </div>
                  <div>
                    <p className="font-medium text-slate-900">Import Clients</p>
                    <p className="text-sm text-slate-500">Add new clients in bulk from Excel</p>
                  </div>
                </button>

                <button
                  className="flex items-center gap-4 p-4 rounded-lg border-2 border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/50 transition-colors text-left"
                  onClick={() => handleTypeSelect('COMPLIANCE_STATUS_UPDATE')}
                >
                  <div className="p-2 rounded-lg bg-emerald-100">
                    <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
                  </div>
                  <div>
                    <p className="font-medium text-slate-900">Update Compliance Status</p>
                    <p className="text-sm text-slate-500">Update GST filing status in bulk</p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Step 2: Upload file */}
          {selectedType && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {selectedType === 'CLIENT_BULK_IMPORT' ? (
                    <Users className="h-5 w-5 text-blue-600" />
                  ) : (
                    <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
                  )}
                  <span className="font-medium text-slate-900">
                    {selectedType === 'CLIENT_BULK_IMPORT' ? 'Import Clients' : 'Update Compliance'}
                  </span>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setSelectedType(null)}>
                  Change
                </Button>
              </div>

              {/* Drag & Drop Zone */}
              <div
                className={`
                  relative border-2 border-dashed rounded-lg p-8 text-center transition-colors
                  ${dragOver ? 'border-blue-500 bg-blue-50' : 'border-slate-300 hover:border-slate-400'}
                  ${selectedFile ? 'bg-slate-50' : ''}
                `}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
              >
                {selectedFile ? (
                  <div className="flex items-center justify-center gap-3">
                    <FileSpreadsheet className="h-10 w-10 text-emerald-600" />
                    <div className="text-left">
                      <p className="font-medium text-slate-900">{selectedFile.name}</p>
                      <p className="text-sm text-slate-500">
                        {(selectedFile.size / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="ml-2"
                      onClick={() => setSelectedFile(null)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <Upload className="h-10 w-10 mx-auto text-slate-400 mb-3" />
                    <p className="text-slate-600 mb-1">
                      Drag and drop your file here, or{' '}
                      <button
                        className="text-blue-600 hover:underline"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        browse
                      </button>
                    </p>
                    <p className="text-sm text-slate-400">
                      Supports .xlsx, .xls, .csv (max 10MB, 1000 rows)
                    </p>
                  </>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFileSelect(file);
                    e.target.value = '';
                  }}
                />
              </div>

              {/* Error Message */}
              {error && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-red-50 text-red-700">
                  <AlertCircle className="h-5 w-5 shrink-0" />
                  <p className="text-sm">{error}</p>
                </div>
              )}

              {/* Actions */}
              <div className="flex justify-end gap-3 pt-2">
                <Button variant="outline" onClick={handleClose} disabled={uploading}>
                  Cancel
                </Button>
                <Button
                  onClick={handleUpload}
                  disabled={!selectedFile || uploading}
                >
                  {uploading ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Uploading...
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4 mr-2" />
                      Upload & Validate
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
