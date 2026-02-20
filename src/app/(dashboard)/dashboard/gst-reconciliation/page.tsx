'use client';

// ===========================================
// GST Reconciliation Page
// ===========================================
// Reconcile GSTR-2B with purchase register
// Primary revenue driver - deterministic matching
// ===========================================

import { useState, useEffect, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import {
  FileSpreadsheet,
  Upload,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  XCircle,
  ArrowRight,
  Building2,
  Calendar,
  FileText,
  Search,
  Play,
  Eye,
  Clock,
  IndianRupee,
  AlertTriangle,
  FileCheck,
  X,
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
  createdAt: string;
  executedAt: string | null;
  client?: {
    id: string;
    businessName: string;
    gstin: string;
  };
}

interface Client {
  id: string;
  businessName: string;
  gstin: string;
}

// ===========================================
// Status Badge Component
// ===========================================

function StatusBadge({ status }: { status: ReconciliationStatus }) {
  const config: Record<ReconciliationStatus, { color: string; icon: React.ElementType; label: string }> = {
    CREATED: { color: 'bg-slate-100 text-slate-700', icon: FileSpreadsheet, label: 'Created' },
    BOOKS_UPLOADED: { color: 'bg-blue-50 text-blue-700', icon: Upload, label: 'Books Uploaded' },
    GSTR2B_UPLOADED: { color: 'bg-blue-50 text-blue-700', icon: Upload, label: 'GSTR-2B Uploaded' },
    READY_TO_RUN: { color: 'bg-amber-50 text-amber-700', icon: Play, label: 'Ready to Run' },
    RUNNING: { color: 'bg-purple-50 text-purple-700', icon: RefreshCw, label: 'Running' },
    COMPLETED: { color: 'bg-emerald-50 text-emerald-700', icon: CheckCircle2, label: 'Completed' },
    FAILED: { color: 'bg-red-50 text-red-700', icon: XCircle, label: 'Failed' },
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
  return date.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

// ===========================================
// Main Component
// ===========================================

export default function GSTReconciliationPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const { toast } = useToast();
  
  const [loading, setLoading] = useState(true);
  const [runs, setRuns] = useState<ReconciliationRun[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [showNewRunModal, setShowNewRunModal] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [selectedPeriod, setSelectedPeriod] = useState('');
  const [creating, setCreating] = useState(false);

  // Fetch reconciliation runs
  const fetchRuns = useCallback(async () => {
    try {
      const response = await fetch('/api/reconciliation/list');
      if (response.ok) {
        const data = await response.json();
        setRuns(data.data?.runs || []);
      }
    } catch (error) {
      console.error('Failed to fetch reconciliation runs:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch clients for dropdown
  const fetchClients = useCallback(async () => {
    try {
      const response = await fetch('/api/clients/list');
      if (response.ok) {
        const data = await response.json();
        setClients(data.data?.clients || []);
      }
    } catch (error) {
      console.error('Failed to fetch clients:', error);
    }
  }, []);

  useEffect(() => {
    fetchRuns();
    fetchClients();
  }, [fetchRuns, fetchClients]);

  // Create new run
  const handleCreateRun = async () => {
    if (!selectedClientId || !selectedPeriod) {
      toast({
        title: 'Validation Error',
        description: 'Please select a client and period',
        variant: 'destructive',
      });
      return;
    }

    setCreating(true);
    try {
      const response = await fetch('/api/reconciliation/create-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: selectedClientId,
          period: selectedPeriod,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        toast({
          title: 'Run Created',
          description: 'Reconciliation run created. Upload your files to proceed.',
        });
        setShowNewRunModal(false);
        setSelectedClientId('');
        setSelectedPeriod('');
        router.push(`/dashboard/gst-reconciliation/${data.data.id}`);
      } else {
        const error = await response.json();
        toast({
          title: 'Error',
          description: error.error || 'Failed to create reconciliation run',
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
      setCreating(false);
    }
  };

  // Get period options (last 12 months)
  const getPeriodOptions = () => {
    const options = [];
    const now = new Date();
    for (let i = 0; i < 12; i++) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const label = date.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
      options.push({ value, label });
    }
    return options;
  };

  // Calculate summary stats from real runs or use demo
  const displayRuns = runs.length > 0 ? runs : [
    // Demo data when no runs exist
    {
      id: 'demo-1',
      clientId: 'c1',
      period: '2025-01',
      status: 'COMPLETED' as ReconciliationStatus,
      booksFileName: 'purchase_register_jan.xlsx',
      gstr2bFileName: 'gstr2b_jan.json',
      totalBooksInvoices: 145,
      totalGstr2bInvoices: 148,
      matchedCount: 142,
      missingIn2bCount: 3,
      missingInBooksCount: 6,
      amountMismatchCount: 2,
      booksItcAmount: 2450000,
      gstr2bItcAmount: 2480000,
      itcDifference: -30000,
      createdAt: new Date().toISOString(),
      executedAt: new Date().toISOString(),
      client: { id: 'c1', businessName: 'ABC Enterprises Pvt Ltd', gstin: '27AABCU9603R1ZM' },
    },
    {
      id: 'demo-2',
      clientId: 'c2',
      period: '2025-01',
      status: 'READY_TO_RUN' as ReconciliationStatus,
      booksFileName: 'books_jan.csv',
      gstr2bFileName: 'gstr2b.xlsx',
      totalBooksInvoices: 89,
      totalGstr2bInvoices: 92,
      matchedCount: null,
      missingIn2bCount: null,
      missingInBooksCount: null,
      amountMismatchCount: null,
      booksItcAmount: null,
      gstr2bItcAmount: null,
      itcDifference: null,
      createdAt: new Date().toISOString(),
      executedAt: null,
      client: { id: 'c2', businessName: 'XYZ Trading Co', gstin: '27AABCU9603R1ZN' },
    },
  ];

  const stats = {
    total: displayRuns.length,
    completed: displayRuns.filter(r => r.status === 'COMPLETED').length,
    pending: displayRuns.filter(r => !['COMPLETED', 'FAILED'].includes(r.status)).length,
    totalItcAtRisk: displayRuns
      .filter(r => r.status === 'COMPLETED')
      .reduce((sum, r) => sum + (r.missingIn2bCount || 0) * 15000, 0), // Approximate ITC at risk
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-3">
            <div className="p-2 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5">
              <FileSpreadsheet className="h-5 w-5 text-primary" />
            </div>
            GST Reconciliation
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Reconcile GSTR-2B with purchase register • Deterministic matching • Auditable results
          </p>
        </div>
        <Button onClick={() => setShowNewRunModal(true)} className="bg-primary hover:bg-primary/90 shadow-sm">
          <Plus className="mr-2 h-4 w-4" />
          New Reconciliation
        </Button>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="overflow-hidden border-l-4 border-l-primary">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-primary/10 rounded-xl">
                <FileSpreadsheet className="h-5 w-5 text-primary" />
              </div>
              <div>
                <div className="text-2xl font-bold text-slate-800">{stats.total}</div>
                <p className="text-xs font-medium text-slate-500">Total Runs</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="overflow-hidden border-l-4 border-l-emerald-500">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-emerald-50 rounded-xl">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              </div>
              <div>
                <div className="text-2xl font-bold text-emerald-600">{stats.completed}</div>
                <p className="text-xs font-medium text-slate-500">Completed</p>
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
                <div className="text-2xl font-bold text-amber-600">{stats.pending}</div>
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
                <div className="text-2xl font-bold text-red-600">{formatCurrency(stats.totalItcAtRisk)}</div>
                <p className="text-xs font-medium text-slate-500">ITC at Risk</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick Start Card */}
      <Card className="border-dashed border-2 border-primary/30 bg-gradient-to-r from-primary/5 to-primary/[0.02] overflow-hidden">
        <CardContent className="py-10">
          <div className="text-center space-y-4">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
              <FileCheck className="h-8 w-8 text-primary" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-slate-800">Start New Reconciliation</h3>
              <p className="text-slate-500 text-sm max-w-lg mx-auto mt-1">
                Upload your Purchase Register and GSTR-2B file. Our deterministic matching engine 
                will identify matched invoices, mismatches, and missing entries with 100% accuracy.
              </p>
            </div>
            <div className="flex justify-center gap-4 pt-2">
              <Button onClick={() => setShowNewRunModal(true)} className="bg-primary hover:bg-primary/90 shadow-sm">
                <Plus className="mr-2 h-4 w-4" />
                Create New Run
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Reconciliation Runs List */}
      <Card className="overflow-hidden">
        <CardHeader className="border-b bg-gradient-to-r from-slate-50 to-white">
          <CardTitle className="text-base font-semibold text-slate-800">Reconciliation Runs</CardTitle>
          <CardDescription>View and manage your GST reconciliation runs</CardDescription>
        </CardHeader>
        <CardContent className="p-4">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-center justify-between p-4 border rounded-xl bg-slate-50/50">
                  <div className="flex items-center gap-4">
                    <Skeleton className="h-10 w-10 rounded-xl" />
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3 w-48" />
                    </div>
                  </div>
                  <Skeleton className="h-6 w-24 rounded-full" />
                </div>
              ))}
            </div>
          ) : displayRuns.length === 0 ? (
            <div className="text-center py-16">
              <div className="mx-auto w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mb-4">
                <FileSpreadsheet className="h-8 w-8 text-slate-400" />
              </div>
              <h3 className="text-lg font-semibold text-slate-800 mb-2">No reconciliation runs yet</h3>
              <p className="text-sm text-slate-500 mb-6">Create your first run to get started</p>
              <Button onClick={() => setShowNewRunModal(true)} className="bg-primary hover:bg-primary/90">
                <Plus className="mr-2 h-4 w-4" />
                Create First Run
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              {displayRuns.map((run) => (
                <div
                  key={run.id}
                  className="group flex items-center justify-between p-4 border rounded-xl bg-gradient-to-r from-slate-50/50 to-white hover:border-primary/30 hover:shadow-md transition-all duration-200 cursor-pointer"
                  onClick={() => router.push(`/dashboard/gst-reconciliation/${run.id}`)}
                >
                  <div className="flex items-center gap-4">
                    <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-primary/15 to-primary/5 flex items-center justify-center">
                      <Building2 className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <div className="font-semibold text-slate-800 group-hover:text-primary transition-colors">{run.client?.businessName || 'Unknown Client'}</div>
                      <div className="text-sm text-slate-500 flex items-center gap-2">
                        <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">{run.client?.gstin || '—'}</span>
                        <span className="text-slate-300">•</span>
                        <span>{formatPeriod(run.period)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-6">
                    {run.status === 'COMPLETED' && (
                      <div className="text-right">
                        <div className="text-sm font-medium">
                          <span className="text-emerald-600">{run.matchedCount}</span>
                          <span className="text-slate-500"> matched</span>
                          {(run.missingIn2bCount || 0) > 0 && (
                            <>
                              <span className="text-slate-300"> • </span>
                              <span className="text-red-600">{run.missingIn2bCount}</span>
                              <span className="text-slate-500"> risky</span>
                            </>
                          )}
                        </div>
                        <div className="text-xs text-slate-400">
                          ITC Diff: {formatCurrency(run.itcDifference)}
                        </div>
                      </div>
                    )}
                    <StatusBadge status={run.status} />
                    <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* New Run Modal */}
      {showNewRunModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 animate-fade-in">
          <Card className="w-full max-w-md mx-4 shadow-xl animate-scale-in">
            <CardHeader className="border-b">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg text-slate-800">New Reconciliation Run</CardTitle>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowNewRunModal(false)}
                  className="hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <CardDescription>
                Select a client and period to start reconciliation
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Client</label>
                <select
                  className="w-full h-10 px-3 border border-slate-200 rounded-xl bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
                  value={selectedClientId}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                >
                  <option value="">Select a client...</option>
                  {clients.map((client) => (
                    <option key={client.id} value={client.id}>
                      {client.businessName} ({client.gstin})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Period</label>
                <select
                  className="w-full h-10 px-3 border border-slate-200 rounded-xl bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
                  value={selectedPeriod}
                  onChange={(e) => setSelectedPeriod(e.target.value)}
                >
                  <option value="">Select period...</option>
                  {getPeriodOptions().map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2 pt-4">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => setShowNewRunModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  className="flex-1 bg-primary hover:bg-primary/90"
                  onClick={handleCreateRun}
                  disabled={creating || !selectedClientId || !selectedPeriod}
                >
                  {creating ? (
                    <>
                      <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    <>
                      <Plus className="mr-2 h-4 w-4" />
                      Create Run
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
