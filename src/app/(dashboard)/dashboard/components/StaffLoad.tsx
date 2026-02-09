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
import { Users, AlertTriangle, RefreshCw, TrendingUp } from 'lucide-react';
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
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="h-4 w-4 text-indigo-600" />
            Staff Workload
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="animate-pulse h-16 bg-gray-100 rounded" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }
  
  if (error) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="h-4 w-4 text-indigo-600" />
            Staff Workload
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-4">
            <p className="text-red-600 text-sm mb-2">{error}</p>
            <Button variant="outline" size="sm" onClick={fetchStaffLoad}>
              <RefreshCw className="h-3 w-3 mr-1" />
              Retry
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }
  
  if (staff.length === 0) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="h-4 w-4 text-indigo-600" />
            Staff Workload
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground py-4 text-center">
            No staff members yet
          </p>
        </CardContent>
      </Card>
    );
  }
  
  return (
    <Card>
      <CardHeader className="pb-2 flex flex-row items-center justify-between">
        <CardTitle className="text-base flex items-center gap-2">
          <Users className="h-4 w-4 text-indigo-600" />
          Staff Workload
        </CardTitle>
        <div className="flex items-center gap-2">
          <div className="text-sm text-muted-foreground flex items-center gap-1">
            <TrendingUp className="h-3 w-3" />
            {firmUtilization}% utilization
          </div>
          <Button variant="ghost" size="sm" onClick={fetchStaffLoad}>
            <RefreshCw className="h-3 w-3" />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {staff.map((member) => {
            const hasOverdue = member.overdueTasks > 0;
            const isOverloaded = member.pendingTasks > 15;
            
            return (
              <div
                key={member.staffId}
                className={`p-3 rounded-lg border ${
                  hasOverdue ? 'border-red-200 bg-red-50' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm truncate">
                        {member.staffName}
                      </span>
                      {hasOverdue && (
                        <AlertTriangle className="h-3 w-3 text-red-500" />
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {member.assignedClients} clients assigned
                    </p>
                  </div>
                  
                  <div className="text-right text-xs">
                    <div className={`font-medium ${hasOverdue ? 'text-red-600' : ''}`}>
                      {member.pendingTasks} pending
                    </div>
                    {hasOverdue && (
                      <div className="text-red-600">
                        {member.overdueTasks} overdue
                      </div>
                    )}
                  </div>
                </div>
                
                {/* Utilization bar */}
                <div className="mt-2">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-muted-foreground">Utilization</span>
                    <span className={`font-medium ${
                      member.utilizationPercent > 100 ? 'text-red-600' : 
                      member.utilizationPercent > 80 ? 'text-orange-600' : 
                      'text-green-600'
                    }`}>
                      {member.utilizationPercent}%
                    </span>
                  </div>
                  <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        member.utilizationPercent > 100 ? 'bg-red-500' :
                        member.utilizationPercent > 80 ? 'bg-orange-500' :
                        member.utilizationPercent > 50 ? 'bg-blue-500' :
                        'bg-green-500'
                      }`}
                      style={{ width: `${Math.min(member.utilizationPercent, 100)}%` }}
                    />
                  </div>
                </div>
                
                <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                  <span>{member.completedThisMonth} completed this month</span>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
