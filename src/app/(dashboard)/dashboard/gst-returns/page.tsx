'use client';

// ===========================================
// GST Returns List Page
// ===========================================
// Display all GST returns with filters and actions
// Supports status filtering, search, and batch operations
// ===========================================

import { useState, useEffect, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { 
  Plus, 
  Search, 
  FileText, 
  Clock, 
  CheckCircle2, 
  AlertCircle,
  Filter,
  RefreshCw,
  Calendar,
  Building2,
  ChevronRight
} from 'lucide-react';

// ===========================================
// Types
// ===========================================

type GSTReturnStatus = 'DRAFT' | 'PREPARED' | 'FILED';
type GSTReturnType = 'GSTR1' | 'GSTR3B' | 'GSTR9' | 'GSTR9C';

interface GSTReturn {
  id: string;
  clientId: string;
  returnType: GSTReturnType;
  period: string;
  status: GSTReturnStatus;
  dueDate: string;
  preparedBy: string | null;
  preparedAt: string | null;
  filedBy: string | null;
  filedAt: string | null;
  createdAt: string;
  client: {
    id: string;
    businessName: string;
    gstin: string;
  };
  _count?: {
    proofs: number;
  };
}

interface GSTReturnFilters {
  status?: GSTReturnStatus;
  returnType?: GSTReturnType;
  clientId?: string;
  periodFrom?: string;
  periodTo?: string;
}

// ===========================================
// Status Configuration
// ===========================================

const STATUS_CONFIG: Record<GSTReturnStatus, { 
  label: string; 
  icon: React.ElementType; 
  color: string;
  bgColor: string;
}> = {
  DRAFT: {
    label: 'Draft',
    icon: FileText,
    color: 'text-gray-600',
    bgColor: 'bg-gray-100',
  },
  PREPARED: {
    label: 'Prepared',
    icon: Clock,
    color: 'text-blue-600',
    bgColor: 'bg-blue-100',
  },
  FILED: {
    label: 'Filed',
    icon: CheckCircle2,
    color: 'text-green-600',
    bgColor: 'bg-green-100',
  },
};

const RETURN_TYPE_LABELS: Record<GSTReturnType, string> = {
  GSTR1: 'GSTR-1',
  GSTR3B: 'GSTR-3B',
  GSTR9: 'GSTR-9',
  GSTR9C: 'GSTR-9C',
};

// ===========================================
// Helper Functions
// ===========================================

function formatPeriod(period: string): string {
  const [year, month] = period.split('-');
  const date = new Date(parseInt(year), parseInt(month) - 1);
  return date.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function isOverdue(dueDate: string, status: GSTReturnStatus): boolean {
  if (status === 'FILED') return false;
  return new Date(dueDate) < new Date();
}

// ===========================================
// Status Badge Component
// ===========================================

function StatusBadge({ status }: { status: GSTReturnStatus }) {
  const config = STATUS_CONFIG[status];
  const Icon = config.icon;
  
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${config.bgColor} ${config.color}`}>
      <Icon className="w-3.5 h-3.5" />
      {config.label}
    </span>
  );
}

// ===========================================
// Return Card Component
// ===========================================

function ReturnCard({ gstReturn }: { gstReturn: GSTReturn }) {
  const overdue = isOverdue(gstReturn.dueDate, gstReturn.status);
  
  return (
    <Link href={`/dashboard/gst-returns/${gstReturn.id}`}>
      <Card className={`hover:shadow-md transition-shadow cursor-pointer ${overdue ? 'border-red-200 bg-red-50/30' : ''}`}>
        <CardContent className="p-4">
          <div className="flex items-start justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm">
                  {RETURN_TYPE_LABELS[gstReturn.returnType]}
                </span>
                <span className="text-gray-400">•</span>
                <span className="text-sm text-gray-600">
                  {formatPeriod(gstReturn.period)}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-gray-600">
                <Building2 className="w-3.5 h-3.5" />
                <span className="text-sm">{gstReturn.client.businessName}</span>
              </div>
              <div className="text-xs text-gray-500">
                GSTIN: {gstReturn.client.gstin}
              </div>
            </div>
            <div className="flex flex-col items-end gap-2">
              <StatusBadge status={gstReturn.status} />
              <div className={`flex items-center gap-1 text-xs ${overdue ? 'text-red-600 font-medium' : 'text-gray-500'}`}>
                <Calendar className="w-3 h-3" />
                Due: {formatDate(gstReturn.dueDate)}
                {overdue && <AlertCircle className="w-3 h-3 ml-1" />}
              </div>
            </div>
          </div>
          
          {/* Footer with metadata */}
          <div className="mt-3 pt-3 border-t flex items-center justify-between text-xs text-gray-500">
            <div className="flex items-center gap-3">
              {gstReturn.preparedAt && (
                <span>Prepared: {formatDate(gstReturn.preparedAt)}</span>
              )}
              {gstReturn.filedAt && (
                <span>Filed: {formatDate(gstReturn.filedAt)}</span>
              )}
              {gstReturn._count?.proofs ? (
                <span className="flex items-center gap-1">
                  <FileText className="w-3 h-3" />
                  {gstReturn._count.proofs} proof(s)
                </span>
              ) : null}
            </div>
            <ChevronRight className="w-4 h-4" />
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

// ===========================================
// Filter Panel Component
// ===========================================

function FilterPanel({ 
  filters, 
  onFilterChange, 
  onClear 
}: { 
  filters: GSTReturnFilters;
  onFilterChange: (filters: GSTReturnFilters) => void;
  onClear: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-3 p-4 bg-gray-50 rounded-lg">
      <div className="flex items-center gap-2">
        <label className="text-sm font-medium text-gray-700">Status:</label>
        <select
          value={filters.status || ''}
          onChange={(e) => onFilterChange({ ...filters, status: e.target.value as GSTReturnStatus || undefined })}
          className="text-sm border rounded-md px-2 py-1.5"
        >
          <option value="">All</option>
          <option value="DRAFT">Draft</option>
          <option value="PREPARED">Prepared</option>
          <option value="FILED">Filed</option>
        </select>
      </div>
      
      <div className="flex items-center gap-2">
        <label className="text-sm font-medium text-gray-700">Type:</label>
        <select
          value={filters.returnType || ''}
          onChange={(e) => onFilterChange({ ...filters, returnType: e.target.value as GSTReturnType || undefined })}
          className="text-sm border rounded-md px-2 py-1.5"
        >
          <option value="">All</option>
          <option value="GSTR1">GSTR-1</option>
          <option value="GSTR3B">GSTR-3B</option>
          <option value="GSTR9">GSTR-9</option>
          <option value="GSTR9C">GSTR-9C</option>
        </select>
      </div>
      
      <div className="flex items-center gap-2">
        <label className="text-sm font-medium text-gray-700">Period:</label>
        <input
          type="month"
          value={filters.periodFrom || ''}
          onChange={(e) => onFilterChange({ ...filters, periodFrom: e.target.value || undefined })}
          className="text-sm border rounded-md px-2 py-1.5"
          placeholder="From"
        />
        <span className="text-gray-400">to</span>
        <input
          type="month"
          value={filters.periodTo || ''}
          onChange={(e) => onFilterChange({ ...filters, periodTo: e.target.value || undefined })}
          className="text-sm border rounded-md px-2 py-1.5"
          placeholder="To"
        />
      </div>
      
      <Button variant="ghost" size="sm" onClick={onClear}>
        Clear Filters
      </Button>
    </div>
  );
}

// ===========================================
// Create Return Modal Component
// ===========================================

function CreateReturnModal({ 
  isOpen, 
  onClose, 
  onCreated,
  clients 
}: { 
  isOpen: boolean;
  onClose: () => void;
  onCreated: () => void;
  clients: Array<{ id: string; businessName: string; gstin: string }>;
}) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    clientId: '',
    returnType: 'GSTR3B' as GSTReturnType,
    period: '',
    dueDate: '',
  });
  const { toast } = useToast();

  // Calculate financial year from period (Indian FY: April to March)
  const getFinancialYear = (period: string): string => {
    if (!period) return '';
    const [year, month] = period.split('-').map(Number);
    // April onwards is the start of a new FY
    const fyStartYear = month >= 4 ? year : year - 1;
    const fyEndYear = (fyStartYear + 1) % 100;
    return `${fyStartYear}-${fyEndYear.toString().padStart(2, '0')}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const financialYear = getFinancialYear(formData.period);
      const response = await fetch('/api/gst-returns/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          financialYear,
          dueDate: formData.dueDate ? new Date(formData.dueDate).toISOString() : undefined,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to create return');
      }

      toast({
        title: 'Return Created',
        description: 'GST return has been created successfully.',
      });
      
      onCreated();
      onClose();
      setFormData({ clientId: '', returnType: 'GSTR3B', period: '', dueDate: '' });
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to create return',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6">
        <h2 className="text-lg font-semibold mb-4">Create New GST Return</h2>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Client
            </label>
            <select
              required
              value={formData.clientId}
              onChange={(e) => setFormData({ ...formData, clientId: e.target.value })}
              className="w-full border rounded-md px-3 py-2"
            >
              <option value="">Select a client</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.businessName} ({client.gstin})
                </option>
              ))}
            </select>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Return Type
            </label>
            <select
              required
              value={formData.returnType}
              onChange={(e) => setFormData({ ...formData, returnType: e.target.value as GSTReturnType })}
              className="w-full border rounded-md px-3 py-2"
            >
              <option value="GSTR1">GSTR-1</option>
              <option value="GSTR3B">GSTR-3B</option>
              <option value="GSTR9">GSTR-9</option>
              <option value="GSTR9C">GSTR-9C</option>
            </select>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Period
            </label>
            <input
              type="month"
              required
              value={formData.period}
              onChange={(e) => setFormData({ ...formData, period: e.target.value })}
              className="w-full border rounded-md px-3 py-2"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Due Date
            </label>
            <input
              type="date"
              required
              value={formData.dueDate}
              onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
              className="w-full border rounded-md px-3 py-2"
            />
          </div>
          
          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Creating...' : 'Create Return'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ===========================================
// Main Page Component
// ===========================================

export default function GSTReturnsPage() {
  const { data: session } = useSession();
  const { toast } = useToast();
  
  const [returns, setReturns] = useState<GSTReturn[]>([]);
  const [clients, setClients] = useState<Array<{ id: string; businessName: string; gstin: string }>>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showFilters, setShowFilters] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [filters, setFilters] = useState<GSTReturnFilters>({});
  
  // Stats
  const stats = {
    total: returns.length,
    draft: returns.filter(r => r.status === 'DRAFT').length,
    prepared: returns.filter(r => r.status === 'PREPARED').length,
    filed: returns.filter(r => r.status === 'FILED').length,
    overdue: returns.filter(r => isOverdue(r.dueDate, r.status)).length,
  };

  // Fetch returns
  const fetchReturns = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (filters.status) params.append('status', filters.status);
      if (filters.returnType) params.append('returnType', filters.returnType);
      if (filters.clientId) params.append('clientId', filters.clientId);
      if (filters.periodFrom) params.append('periodFrom', filters.periodFrom);
      if (filters.periodTo) params.append('periodTo', filters.periodTo);
      
      const response = await fetch(`/api/gst-returns/list?${params.toString()}`);
      if (!response.ok) throw new Error('Failed to fetch returns');
      
      const data = await response.json();
      setReturns(data.returns || []);
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to load GST returns',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  }, [filters, toast]);

  // Fetch clients for create modal
  const fetchClients = useCallback(async () => {
    try {
      const response = await fetch('/api/clients');
      if (!response.ok) return;
      
      const data = await response.json();
      setClients(data.data || []);
    } catch (error) {
      // Silent fail - clients are optional for viewing
    }
  }, []);

  useEffect(() => {
    fetchReturns();
    fetchClients();
  }, [fetchReturns, fetchClients]);

  // Handle filter changes
  const handleFilterChange = (newFilters: GSTReturnFilters) => {
    setFilters(newFilters);
  };

  const handleClearFilters = () => {
    setFilters({});
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">GST Returns</h1>
          <p className="text-gray-600 mt-1">
            Track and manage GST return filings with complete audit trail
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowFilters(!showFilters)}
          >
            <Filter className="w-4 h-4 mr-2" />
            Filters
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setIsLoading(true);
              fetchReturns();
            }}
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          {(session?.user as { role?: string })?.role !== 'BUSINESS_CLIENT' && (
            <Button onClick={() => setShowCreateModal(true)}>
              <Plus className="w-4 h-4 mr-2" />
              New Return
            </Button>
          )}
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold">{stats.total}</div>
            <div className="text-sm text-gray-600">Total Returns</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-gray-600">{stats.draft}</div>
            <div className="text-sm text-gray-600">Draft</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-blue-600">{stats.prepared}</div>
            <div className="text-sm text-gray-600">Prepared</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold text-green-600">{stats.filed}</div>
            <div className="text-sm text-gray-600">Filed</div>
          </CardContent>
        </Card>
        <Card className={stats.overdue > 0 ? 'border-red-200 bg-red-50' : ''}>
          <CardContent className="p-4">
            <div className={`text-2xl font-bold ${stats.overdue > 0 ? 'text-red-600' : 'text-gray-600'}`}>
              {stats.overdue}
            </div>
            <div className="text-sm text-gray-600">Overdue</div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      {showFilters && (
        <FilterPanel
          filters={filters}
          onFilterChange={handleFilterChange}
          onClear={handleClearFilters}
        />
      )}

      {/* Returns List */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <RefreshCw className="w-8 h-8 animate-spin text-gray-400" />
        </div>
      ) : returns.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <FileText className="w-12 h-12 mx-auto text-gray-400 mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              No GST Returns Found
            </h3>
            <p className="text-gray-600 mb-4">
              {Object.keys(filters).length > 0
                ? 'Try adjusting your filters'
                : 'Create your first GST return to get started'}
            </p>
            {(session?.user as { role?: string })?.role !== 'BUSINESS_CLIENT' && (
              <Button onClick={() => setShowCreateModal(true)}>
                <Plus className="w-4 h-4 mr-2" />
                Create Return
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {returns.map((gstReturn) => (
            <ReturnCard key={gstReturn.id} gstReturn={gstReturn} />
          ))}
        </div>
      )}

      {/* Create Modal */}
      <CreateReturnModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onCreated={fetchReturns}
        clients={clients}
      />
    </div>
  );
}
