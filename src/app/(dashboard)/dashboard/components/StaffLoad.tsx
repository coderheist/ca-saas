// ===========================================
// Staff Load Component
// ===========================================
// Shows staff workload overview
// CA_OWNER only - for load balancing
// ===========================================

'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Users, AlertTriangle, RefreshCw, TrendingUp, AlertCircle, UserPlus } from 'lucide-react';
import type { StaffWorkload } from '@/domain/dashboard/dashboard.types';

// ===========================================
// Types
// ===========================================

interface StaffLoadProps {
  isOwner: boolean;
}

// ===========================================
// Component
// ===========================================

export function StaffLoad({ isOwner }: StaffLoadProps) {
  const [staff, setStaff] = useState<StaffWorkload[]>([]);
  const [firmUtilization, setFirmUtilization] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  useEffect(() => {
    if (isOwner) {
      fetchStaffLoad();
    }
  }, [isOwner]);
  
  async function fetchStaffLoad() {
    try {
      setLoading(true);
      setError(null);
      
      const res = await fetch('/api/dashboard/staff-load');
      const data = await res.json();
      
      if (!data.success) {
        throw new Error(data.error?.message || 'Failed to load staff data');
      }
      
      setStaff(data.data.staff);
      setFirmUtilization(data.data.firmUtilization);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }
  
  // Don't render for non-owners
  if (!isOwner) {
    return null;
  }
  
  if (loading) {
    return (
      <Card className="overflow-hidden">
        <CardHeader className="pb-3 border-b bg-gradient-to-r from-indigo-50/50 to-slate-50/50">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-indigo-100">
              <Users className="h-4 w-4 text-indigo-600" />
            </div>
            Staff Workload
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="p-4 rounded-xl border bg-slate-50/50">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                  <div className="text-right space-y-1">
                    <Skeleton className="h-4 w-16 ml-auto" />
                    <Skeleton className="h-3 w-12 ml-auto" />
                  </div>
                </div>
                <Skeleton className="h-2 w-full rounded-full" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }
  
  if (error) {
    return (
      <Card className="overflow-hidden">
        <CardHeader className="pb-3 border-b bg-gradient-to-r from-indigo-50/50 to-slate-50/50">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-indigo-100">
              <Users className="h-4 w-4 text-indigo-600" />
            </div>
            Staff Workload
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="text-center py-8">
            <div className="mx-auto w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mb-3">
              <AlertCircle className="h-6 w-6 text-red-500" />
            </div>
            <p className="text-red-600 font-medium text-sm mb-1">Failed to load staff data</p>
            <p className="text-slate-500 text-xs mb-4">{error}</p>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={fetchStaffLoad}
              className="hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200"
            >
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
              Try again
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }
  
  if (staff.length === 0) {
    return (
      <Card className="overflow-hidden">
        <CardHeader className="pb-3 border-b bg-gradient-to-r from-indigo-50/50 to-slate-50/50">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-indigo-100">
              <Users className="h-4 w-4 text-indigo-600" />
            </div>
            Staff Workload
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="text-center py-8">
            <div className="mx-auto w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mb-3">
              <UserPlus className="h-6 w-6 text-slate-400" />
            </div>
            <p className="font-medium text-slate-700 text-sm mb-1">No staff members yet</p>
            <p className="text-slate-500 text-xs">Add team members to track workload</p>
          </div>
        </CardContent>
      </Card>
    );
  }
  
  // Calculate utilization color
  const getUtilizationColor = (percent: number) => {
    if (percent > 100) return { bg: 'bg-red-500', text: 'text-red-600' };
    if (percent > 80) return { bg: 'bg-amber-500', text: 'text-amber-600' };
    if (percent > 50) return { bg: 'bg-blue-500', text: 'text-blue-600' };
    return { bg: 'bg-emerald-500', text: 'text-emerald-600' };
  };
  
  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3 border-b bg-gradient-to-r from-indigo-50/50 to-slate-50/50 flex flex-row items-center justify-between">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-indigo-100">
            <Users className="h-4 w-4 text-indigo-600" />
          </div>
          Staff Workload
        </CardTitle>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-sm">
            <div className="p-1 rounded bg-slate-100">
              <TrendingUp className="h-3 w-3 text-slate-600" />
            </div>
            <span className="text-slate-600 font-medium">{firmUtilization}%</span>
            <span className="text-slate-400 text-xs">firm avg</span>
          </div>
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={fetchStaffLoad}
            className="h-8 w-8 p-0 hover:bg-indigo-100 hover:text-indigo-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="pt-4">
        <div className="space-y-3">
          {staff.map((member) => {
            const hasOverdue = member.overdueTasks > 0;
            const utilColor = getUtilizationColor(member.utilizationPercent);
            
            return (
              <div
                key={member.staffId}
                className={`p-4 rounded-xl border transition-all duration-200 hover:shadow-md ${
                  hasOverdue 
                    ? 'border-red-200 bg-gradient-to-r from-red-50/80 to-white' 
                    : 'border-slate-200 bg-gradient-to-r from-slate-50/50 to-white hover:border-indigo-200'
                }`}
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="font-medium text-sm text-slate-800 truncate">
                        {member.staffName}
                      </span>
                      {hasOverdue && (
                        <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-red-100 text-red-600">
                          <AlertTriangle className="h-3 w-3" />
                          <span className="text-xs font-medium">{member.overdueTasks}</span>
                        </div>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      {member.assignedClients} clients assigned
                    </p>
                  </div>
                  
                  <div className="text-right shrink-0">
                    <div className={`font-semibold text-sm ${hasOverdue ? 'text-red-600' : 'text-slate-700'}`}>
                      {member.pendingTasks} pending
                    </div>
                    <div className="text-xs text-slate-400">
                      {member.completedThisMonth} done this month
                    </div>
                  </div>
                </div>
                
                {/* Utilization bar */}
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-500">Utilization</span>
                    <span className={`font-semibold ${utilColor.text}`}>
                      {member.utilizationPercent}%
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${utilColor.bg}`}
                      style={{ width: `${Math.min(member.utilizationPercent, 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
