'use client';

// ===========================================
// GST Return Detail Page
// ===========================================
// View return details, manage status transitions,
// upload and view filing proofs
// ===========================================

import { useState, useEffect, useCallback, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import {
  ArrowLeft,
  FileText,
  Clock,
  CheckCircle2,
  Upload,
  Calendar,
  Building2,
  User,
  AlertCircle,
  Download,
  ExternalLink,
  Shield,
  History,
  ChevronRight,
  Loader2,
  Trash2,
} from 'lucide-react';

// ===========================================
// Types
// ===========================================

type GSTReturnStatus = 'DRAFT' | 'PREPARED' | 'FILED';
type GSTReturnType = 'GSTR1' | 'GSTR3B' | 'GSTR9' | 'GSTR9C';
type ProofType = 'FILING_ACKNOWLEDGMENT' | 'PORTAL_SCREENSHOT' | 'CHALLAN' | 'OTHER';

interface GSTReturnProof {
  id: string;
  proofType: ProofType;
  fileName: string;
  fileUrl: string;
  mimeType: string;
  fileSize: number;
  uploadedBy: string;
  uploadedAt: string;
  notes: string | null;
  uploader?: {
    name: string | null;
    email: string;
  };
}

interface GSTReturnDetail {
  id: string;
  clientId: string;
  returnType: GSTReturnType;
  period: string;
  status: GSTReturnStatus;
  dueDate: string;
  filedAt: string | null;
  arn: string | null;
  preparedBy: string | null;
  preparedAt: string | null;
  filedBy: string | null;
  createdAt: string;
  updatedAt: string;
  client: {
    id: string;
    businessName: string;
    gstin: string;
    contactPerson: string | null;
    email: string | null;
    phone: string | null;
  };
  proofs: GSTReturnProof[];
  preparer?: {
    name: string | null;
    email: string;
  };
  filer?: {
    name: string | null;
    email: string;
  };
}

// ===========================================
// Constants
// ===========================================

const STATUS_CONFIG: Record<GSTReturnStatus, {
  label: string;
  icon: React.ElementType;
  color: string;
  bgColor: string;
  description: string;
}> = {
  DRAFT: {
    label: 'Draft',
    icon: FileText,
    color: 'text-gray-600',
    bgColor: 'bg-gray-100',
    description: 'Return is being prepared',
  },
  PREPARED: {
    label: 'Prepared',
    icon: Clock,
    color: 'text-blue-600',
    bgColor: 'bg-blue-100',
    description: 'Ready for filing on GST portal',
  },
  FILED: {
    label: 'Filed',
    icon: CheckCircle2,
    color: 'text-green-600',
    bgColor: 'bg-green-100',
    description: 'Successfully filed on GST portal',
  },
};

const RETURN_TYPE_LABELS: Record<GSTReturnType, string> = {
  GSTR1: 'GSTR-1 (Outward Supplies)',
  GSTR3B: 'GSTR-3B (Summary Return)',
  GSTR9: 'GSTR-9 (Annual Return)',
  GSTR9C: 'GSTR-9C (Reconciliation Statement)',
};

const PROOF_TYPE_LABELS: Record<ProofType, string> = {
  FILING_ACKNOWLEDGMENT: 'Filing Acknowledgment',
  PORTAL_SCREENSHOT: 'Portal Screenshot',
  CHALLAN: 'Challan/Payment Receipt',
  OTHER: 'Other Document',
};

const ALLOWED_TRANSITIONS: Record<GSTReturnStatus, GSTReturnStatus[]> = {
  DRAFT: ['PREPARED'],
  PREPARED: ['FILED'],
  FILED: [],
};

// ===========================================
// Helper Functions
// ===========================================

function formatPeriod(period: string): string {
  const [year, month] = period.split('-');
  const date = new Date(parseInt(year), parseInt(month) - 1);
  return date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTime(dateString: string): string {
  return new Date(dateString).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isOverdue(dueDate: string, status: GSTReturnStatus): boolean {
  if (status === 'FILED') return false;
  return new Date(dueDate) < new Date();
}

// ===========================================
// Status Badge Component
// ===========================================

function StatusBadge({ status, large = false }: { status: GSTReturnStatus; large?: boolean }) {
  const config = STATUS_CONFIG[status];
  const Icon = config.icon;

  if (large) {
    return (
      <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg ${config.bgColor}`}>
        <Icon className={`w-5 h-5 ${config.color}`} />
        <div>
          <div className={`font-semibold ${config.color}`}>{config.label}</div>
          <div className="text-xs text-gray-600">{config.description}</div>
        </div>
      </div>
    );
  }

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${config.bgColor} ${config.color}`}>
      <Icon className="w-3.5 h-3.5" />
      {config.label}
    </span>
  );
}

// ===========================================
// Status Timeline Component
// ===========================================

function StatusTimeline({ gstReturn }: { gstReturn: GSTReturnDetail }) {
  const steps = [
    {
      status: 'DRAFT' as GSTReturnStatus,
      label: 'Created',
      date: gstReturn.createdAt,
      user: null,
      completed: true,
    },
    {
      status: 'PREPARED' as GSTReturnStatus,
      label: 'Prepared',
      date: gstReturn.preparedAt,
      user: gstReturn.preparer?.name || gstReturn.preparer?.email,
      completed: gstReturn.status === 'PREPARED' || gstReturn.status === 'FILED',
    },
    {
      status: 'FILED' as GSTReturnStatus,
      label: 'Filed',
      date: gstReturn.filedAt,
      user: gstReturn.filer?.name || gstReturn.filer?.email,
      completed: gstReturn.status === 'FILED',
    },
  ];

  return (
    <div className="flex items-center gap-2">
      {steps.map((step, index) => (
        <div key={step.status} className="flex items-center">
          <div className={`flex flex-col items-center ${step.completed ? '' : 'opacity-50'}`}>
            <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
              step.completed ? STATUS_CONFIG[step.status].bgColor : 'bg-gray-100'
            }`}>
              {step.completed ? (
                <CheckCircle2 className={`w-4 h-4 ${STATUS_CONFIG[step.status].color}`} />
              ) : (
                <div className="w-2 h-2 rounded-full bg-gray-300" />
              )}
            </div>
            <div className="text-xs mt-1 text-center">
              <div className={step.completed ? 'font-medium' : 'text-gray-500'}>
                {step.label}
              </div>
              {step.date && (
                <div className="text-gray-500 text-[10px]">
                  {formatDate(step.date)}
                </div>
              )}
            </div>
          </div>
          {index < steps.length - 1 && (
            <div className={`w-16 h-0.5 mx-2 ${
              steps[index + 1].completed ? 'bg-green-300' : 'bg-gray-200'
            }`} />
          )}
        </div>
      ))}
    </div>
  );
}

// ===========================================
// Proof Card Component
// ===========================================

function ProofCard({ proof }: { proof: GSTReturnProof }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <FileText className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <div className="font-medium text-sm">{proof.fileName}</div>
              <div className="text-xs text-gray-500 mt-0.5">
                {PROOF_TYPE_LABELS[proof.proofType]} • {formatFileSize(proof.fileSize)}
              </div>
              <div className="text-xs text-gray-500 mt-1">
                Uploaded by {proof.uploader?.name || proof.uploader?.email || 'Unknown'} on {formatDateTime(proof.uploadedAt)}
              </div>
              {proof.notes && (
                <div className="text-xs text-gray-600 mt-2 italic">
                  "{proof.notes}"
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => window.open(proof.fileUrl, '_blank')}
            >
              <ExternalLink className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              asChild
            >
              <a href={proof.fileUrl} download={proof.fileName}>
                <Download className="w-4 h-4" />
              </a>
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ===========================================
// Upload Proof Modal
// ===========================================

function UploadProofModal({
  isOpen,
  onClose,
  returnId,
  onUploaded,
}: {
  isOpen: boolean;
  onClose: () => void;
  returnId: string;
  onUploaded: () => void;
}) {
  const [isUploading, setIsUploading] = useState(false);
  const [proofType, setProofType] = useState<ProofType>('FILING_ACKNOWLEDGMENT');
  const [notes, setNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file size (10MB max)
      if (file.size > 10 * 1024 * 1024) {
        toast({
          title: 'File too large',
          description: 'Maximum file size is 10MB',
          variant: 'destructive',
        });
        return;
      }
      setSelectedFile(file);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) return;

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('returnId', returnId);
      formData.append('proofType', proofType);
      if (notes) formData.append('notes', notes);

      const response = await fetch('/api/gst-returns/upload-proof', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to upload proof');
      }

      toast({
        title: 'Proof Uploaded',
        description: 'Filing proof has been uploaded successfully.',
      });

      onUploaded();
      onClose();
      setSelectedFile(null);
      setNotes('');
    } catch (error) {
      toast({
        title: 'Upload Failed',
        description: error instanceof Error ? error.message : 'Failed to upload proof',
        variant: 'destructive',
      });
    } finally {
      setIsUploading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6">
        <h2 className="text-lg font-semibold mb-4">Upload Filing Proof</h2>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Proof Type
            </label>
            <select
              value={proofType}
              onChange={(e) => setProofType(e.target.value as ProofType)}
              className="w-full border rounded-md px-3 py-2"
            >
              <option value="FILING_ACKNOWLEDGMENT">Filing Acknowledgment</option>
              <option value="PORTAL_SCREENSHOT">Portal Screenshot</option>
              <option value="CHALLAN">Challan/Payment Receipt</option>
              <option value="OTHER">Other Document</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              File
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={handleFileSelect}
              className="hidden"
            />
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed rounded-lg p-6 text-center cursor-pointer hover:border-blue-400 transition-colors"
            >
              {selectedFile ? (
                <div>
                  <FileText className="w-8 h-8 mx-auto text-blue-600 mb-2" />
                  <div className="font-medium">{selectedFile.name}</div>
                  <div className="text-sm text-gray-500">
                    {formatFileSize(selectedFile.size)}
                  </div>
                </div>
              ) : (
                <div>
                  <Upload className="w-8 h-8 mx-auto text-gray-400 mb-2" />
                  <div className="text-gray-600">Click to select file</div>
                  <div className="text-xs text-gray-500 mt-1">
                    PDF, PNG, JPG up to 10MB
                  </div>
                </div>
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Notes (optional)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add any relevant notes about this proof..."
              className="w-full border rounded-md px-3 py-2 h-20 resize-none"
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-4 mt-4 border-t">
          <Button variant="outline" onClick={onClose} disabled={isUploading}>
            Cancel
          </Button>
          <Button onClick={handleUpload} disabled={!selectedFile || isUploading}>
            {isUploading ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Uploading...
              </>
            ) : (
              <>
                <Upload className="w-4 h-4 mr-2" />
                Upload Proof
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ===========================================
// Status Transition Modal
// ===========================================

function StatusTransitionModal({
  isOpen,
  onClose,
  gstReturn,
  targetStatus,
  onTransitioned,
}: {
  isOpen: boolean;
  onClose: () => void;
  gstReturn: GSTReturnDetail;
  targetStatus: GSTReturnStatus;
  onTransitioned: () => void;
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [arn, setArn] = useState('');
  const { toast } = useToast();

  const handleTransition = async () => {
    setIsSubmitting(true);
    try {
      const body: Record<string, string> = {
        returnId: gstReturn.id,
        newStatus: targetStatus,
      };
      
      if (targetStatus === 'FILED' && arn) {
        body.arn = arn;
      }

      const response = await fetch('/api/gst-returns/update-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to update status');
      }

      toast({
        title: 'Status Updated',
        description: `Return marked as ${STATUS_CONFIG[targetStatus].label}`,
      });

      onTransitioned();
      onClose();
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to update status',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const config = STATUS_CONFIG[targetStatus];
  const requiresProof = targetStatus === 'FILED' && gstReturn.proofs.length === 0;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6">
        <h2 className="text-lg font-semibold mb-4">
          Update Return Status
        </h2>

        <div className={`p-4 rounded-lg ${config.bgColor} mb-4`}>
          <div className="flex items-center gap-2">
            <config.icon className={`w-5 h-5 ${config.color}`} />
            <span className={`font-semibold ${config.color}`}>
              Mark as {config.label}
            </span>
          </div>
          <p className="text-sm text-gray-600 mt-1">{config.description}</p>
        </div>

        {requiresProof && (
          <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg mb-4">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-5 h-5 text-yellow-600 mt-0.5" />
              <div>
                <div className="font-medium text-yellow-800">Proof Required</div>
                <p className="text-sm text-yellow-700 mt-1">
                  You must upload at least one filing proof before marking this return as Filed.
                </p>
              </div>
            </div>
          </div>
        )}

        {targetStatus === 'FILED' && (
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              ARN (Acknowledgment Reference Number)
            </label>
            <input
              type="text"
              value={arn}
              onChange={(e) => setArn(e.target.value)}
              placeholder="Enter ARN from GST portal"
              className="w-full border rounded-md px-3 py-2"
            />
            <p className="text-xs text-gray-500 mt-1">
              Optional but recommended for audit trail
            </p>
          </div>
        )}

        <div className="bg-gray-50 p-3 rounded-lg mb-4">
          <div className="flex items-center gap-2 text-sm text-gray-600">
            <Shield className="w-4 h-4" />
            <span>This action will be recorded in the audit trail</span>
          </div>
        </div>

        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            onClick={handleTransition}
            disabled={isSubmitting || requiresProof}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Updating...
              </>
            ) : (
              `Mark as ${config.label}`
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ===========================================
// Main Page Component
// ===========================================

export default function GSTReturnDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { data: session } = useSession();
  const { toast } = useToast();

  const returnId = params.returnId as string;

  const [gstReturn, setGstReturn] = useState<GSTReturnDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showTransitionModal, setShowTransitionModal] = useState(false);
  const [targetStatus, setTargetStatus] = useState<GSTReturnStatus>('PREPARED');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Fetch return details
  const fetchReturn = useCallback(async () => {
    try {
      const response = await fetch(`/api/gst-returns/${returnId}`);
      if (!response.ok) {
        if (response.status === 404) {
          toast({
            title: 'Not Found',
            description: 'GST return not found',
            variant: 'destructive',
          });
          router.push('/dashboard/gst-returns');
          return;
        }
        throw new Error('Failed to fetch return');
      }

      const data = await response.json();
      setGstReturn(data.return);
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to load GST return details',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  }, [returnId, router, toast]);

  useEffect(() => {
    fetchReturn();
  }, [fetchReturn]);

  const handleTransitionClick = (status: GSTReturnStatus) => {
    setTargetStatus(status);
    setShowTransitionModal(true);
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const response = await fetch(`/api/gst-returns/${returnId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to delete return');
      }

      toast({
        title: 'Deleted',
        description: 'GST return has been deleted',
      });
      router.push('/dashboard/gst-returns');
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to delete return',
        variant: 'destructive',
      });
      setShowDeleteConfirm(false);
    } finally {
      setDeleting(false);
    }
  };

  const userRole = (session?.user as { role?: string })?.role;
  const canManage = userRole !== 'BUSINESS_CLIENT';
  const nextStatuses = gstReturn ? ALLOWED_TRANSITIONS[gstReturn.status] : [];
  const canDelete = gstReturn?.status === 'DRAFT' && canManage;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
      </div>
    );
  }

  if (!gstReturn) {
    return null;
  }

  const overdue = isOverdue(gstReturn.dueDate, gstReturn.status);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back
        </Button>
        <div className="h-6 w-px bg-gray-200" />
        <nav className="text-sm text-gray-500">
          <Link href="/dashboard/gst-returns" className="hover:text-gray-700">
            GST Returns
          </Link>
          <span className="mx-2">/</span>
          <span className="text-gray-900">{RETURN_TYPE_LABELS[gstReturn.returnType].split(' ')[0]}</span>
        </nav>
      </div>

      {/* Return Header Card */}
      <Card>
        <CardContent className="p-6">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <h1 className="text-2xl font-bold text-gray-900">
                  {RETURN_TYPE_LABELS[gstReturn.returnType].split(' ')[0]}
                </h1>
                <StatusBadge status={gstReturn.status} />
              </div>
              <p className="text-gray-600">
                {formatPeriod(gstReturn.period)}
              </p>
              <div className="flex items-center gap-4 mt-3 text-sm text-gray-600">
                <div className="flex items-center gap-1.5">
                  <Building2 className="w-4 h-4" />
                  {gstReturn.client?.businessName || 'Unknown Client'}
                </div>
                <div className="flex items-center gap-1.5">
                  GSTIN: {gstReturn.client?.gstin || 'N/A'}
                </div>
              </div>
            </div>

            <div className="text-right">
              <div className={`flex items-center gap-2 text-sm ${overdue ? 'text-red-600 font-medium' : 'text-gray-600'}`}>
                <Calendar className="w-4 h-4" />
                Due: {formatDate(gstReturn.dueDate)}
                {overdue && <AlertCircle className="w-4 h-4" />}
              </div>
              {gstReturn.arn && (
                <div className="text-sm text-gray-500 mt-1">
                  ARN: {gstReturn.arn}
                </div>
              )}
            </div>
          </div>

          {/* Status Timeline */}
          <div className="mt-6 pt-6 border-t">
            <h3 className="text-sm font-medium text-gray-700 mb-4">Status Timeline</h3>
            <StatusTimeline gstReturn={gstReturn} />
          </div>

          {/* Action Buttons */}
          {canManage && (nextStatuses.length > 0 || canDelete) && (
            <div className="mt-6 pt-6 border-t flex items-center justify-between">
              <div className="flex items-center gap-3">
                {nextStatuses.map((status) => (
                  <Button
                    key={status}
                    onClick={() => handleTransitionClick(status)}
                    className={status === 'FILED' ? 'bg-green-600 hover:bg-green-700' : ''}
                  >
                    <ChevronRight className="w-4 h-4 mr-2" />
                    Mark as {STATUS_CONFIG[status].label}
                  </Button>
                ))}
              </div>
              {canDelete && (
                <Button
                  variant="outline"
                  className="text-red-600 border-red-200 hover:bg-red-50"
                  onClick={() => setShowDeleteConfirm(true)}
                >
                  <Trash2 className="w-4 h-4 mr-2" />
                  Delete Draft
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Two Column Layout */}
      <div className="grid md:grid-cols-2 gap-6">
        {/* Client Details */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Building2 className="w-5 h-5" />
              Client Details
            </CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-3">
              <div>
                <dt className="text-sm text-gray-500">Business Name</dt>
                <dd className="font-medium">{gstReturn.client.businessName}</dd>
              </div>
              <div>
                <dt className="text-sm text-gray-500">GSTIN</dt>
                <dd className="font-mono">{gstReturn.client.gstin}</dd>
              </div>
              {gstReturn.client.contactPerson && (
                <div>
                  <dt className="text-sm text-gray-500">Contact Person</dt>
                  <dd>{gstReturn.client.contactPerson}</dd>
                </div>
              )}
              {gstReturn.client.email && (
                <div>
                  <dt className="text-sm text-gray-500">Email</dt>
                  <dd>{gstReturn.client.email}</dd>
                </div>
              )}
              {gstReturn.client.phone && (
                <div>
                  <dt className="text-sm text-gray-500">Phone</dt>
                  <dd>{gstReturn.client.phone}</dd>
                </div>
              )}
            </dl>
          </CardContent>
        </Card>

        {/* Audit Information */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <History className="w-5 h-5" />
              Audit Trail
            </CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-3">
              <div>
                <dt className="text-sm text-gray-500">Created</dt>
                <dd>{formatDateTime(gstReturn.createdAt)}</dd>
              </div>
              {gstReturn.preparedAt && (
                <div>
                  <dt className="text-sm text-gray-500">Prepared</dt>
                  <dd>
                    {formatDateTime(gstReturn.preparedAt)}
                    {gstReturn.preparer && (
                      <span className="text-gray-500 ml-2">
                        by {gstReturn.preparer.name || gstReturn.preparer.email}
                      </span>
                    )}
                  </dd>
                </div>
              )}
              {gstReturn.filedAt && (
                <div>
                  <dt className="text-sm text-gray-500">Filed</dt>
                  <dd>
                    {formatDateTime(gstReturn.filedAt)}
                    {gstReturn.filer && (
                      <span className="text-gray-500 ml-2">
                        by {gstReturn.filer.name || gstReturn.filer.email}
                      </span>
                    )}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-sm text-gray-500">Last Updated</dt>
                <dd>{formatDateTime(gstReturn.updatedAt)}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>

      {/* Filing Proofs */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <Shield className="w-5 h-5" />
              Filing Proofs
            </CardTitle>
            <CardDescription>
              Documents proving the return was filed on the GST portal
            </CardDescription>
          </div>
          {canManage && gstReturn.status !== 'FILED' && (
            <Button onClick={() => setShowUploadModal(true)}>
              <Upload className="w-4 h-4 mr-2" />
              Upload Proof
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {gstReturn.proofs.length === 0 ? (
            <div className="text-center py-8">
              <FileText className="w-12 h-12 mx-auto text-gray-300 mb-3" />
              <p className="text-gray-500">No filing proofs uploaded yet</p>
              {canManage && gstReturn.status !== 'FILED' && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => setShowUploadModal(true)}
                >
                  <Upload className="w-4 h-4 mr-2" />
                  Upload First Proof
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {gstReturn.proofs.map((proof) => (
                <ProofCard key={proof.id} proof={proof} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modals */}
      <UploadProofModal
        isOpen={showUploadModal}
        onClose={() => setShowUploadModal(false)}
        returnId={returnId}
        onUploaded={fetchReturn}
      />

      <StatusTransitionModal
        isOpen={showTransitionModal}
        onClose={() => setShowTransitionModal(false)}
        gstReturn={gstReturn}
        targetStatus={targetStatus}
        onTransitioned={fetchReturn}
      />

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6">
            <h2 className="text-lg font-semibold text-red-600 mb-2">Delete GST Return</h2>
            <p className="text-gray-600 mb-4">
              Are you sure you want to delete this draft return for{' '}
              <strong>{gstReturn.client.businessName}</strong> ({formatPeriod(gstReturn.period)})?
              This action cannot be undone.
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
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  'Delete Return'
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
