'use client';

// ===========================================
// Reports Page
// ===========================================
// Analytics and reports for firm performance
// ===========================================

import { useState } from 'react';
import { useSession } from 'next-auth/react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  BarChart3,
  TrendingUp,
  Users,
  FileText,
  Calendar,
  Download,
  Filter,
  PieChart,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

// ===========================================
// Types
// ===========================================

interface ReportMetric {
  label: string;
  value: string | number;
  change: number;
  changeType: 'increase' | 'decrease' | 'neutral';
}

// ===========================================
// Metric Card Component
// ===========================================

function MetricCard({ metric }: { metric: ReportMetric }) {
  const ChangeIcon = metric.changeType === 'increase' ? ArrowUpRight : ArrowDownRight;
  const changeColor = metric.changeType === 'increase' ? 'text-green-600' : 'text-red-600';

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {metric.label}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{metric.value}</div>
        <div className={`flex items-center text-xs ${changeColor}`}>
          <ChangeIcon className="h-3 w-3 mr-1" />
          {Math.abs(metric.change)}% from last month
        </div>
      </CardContent>
    </Card>
  );
}

// ===========================================
// Main Component
// ===========================================

export default function ReportsPage() {
  const { data: session } = useSession();
  const [dateRange, setDateRange] = useState('thisMonth');

  // Mock metrics data
  const metrics: ReportMetric[] = [
    { label: 'Total Clients', value: 45, change: 12, changeType: 'increase' },
    { label: 'Tasks Completed', value: 156, change: 8, changeType: 'increase' },
    { label: 'Compliance Rate', value: '94%', change: 3, changeType: 'increase' },
    { label: 'Avg Response Time', value: '2.3 days', change: 15, changeType: 'decrease' },
  ];

  // Mock compliance summary
  const complianceSummary = {
    onTime: 142,
    delayed: 8,
    pending: 23,
    overdue: 5,
  };

  // Mock client activity
  const clientActivity = [
    { name: 'ABC Enterprises', filings: 12, compliance: 100 },
    { name: 'XYZ Trading Co', filings: 10, compliance: 90 },
    { name: 'Tech Solutions Ltd', filings: 8, compliance: 95 },
    { name: 'Global Imports', filings: 11, compliance: 85 },
    { name: 'Local Services', filings: 9, compliance: 92 },
  ];

  // Mock monthly trend data
  const monthlyTrend = [
    { month: 'Sep', completed: 45, pending: 12 },
    { month: 'Oct', completed: 52, pending: 8 },
    { month: 'Nov', completed: 48, pending: 15 },
    { month: 'Dec', completed: 61, pending: 10 },
    { month: 'Jan', completed: 58, pending: 14 },
    { month: 'Feb', completed: 42, pending: 23 },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Reports & Analytics</h1>
          <p className="text-muted-foreground">Track your firm&apos;s performance and compliance metrics</p>
        </div>
        <div className="flex gap-2">
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            className="px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="thisWeek">This Week</option>
            <option value="thisMonth">This Month</option>
            <option value="lastMonth">Last Month</option>
            <option value="thisQuarter">This Quarter</option>
            <option value="thisYear">This Year</option>
          </select>
          <Button variant="outline">
            <Download className="mr-2 h-4 w-4" />
            Export
          </Button>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {metrics.map((metric, index) => (
          <MetricCard key={index} metric={metric} />
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Compliance Summary */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PieChart className="h-5 w-5" />
              Compliance Summary
            </CardTitle>
            <CardDescription>Task completion status breakdown</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-green-500"></div>
                  <span className="text-sm">Completed On Time</span>
                </div>
                <span className="font-semibold">{complianceSummary.onTime}</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-yellow-500"></div>
                  <span className="text-sm">Completed (Delayed)</span>
                </div>
                <span className="font-semibold">{complianceSummary.delayed}</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-blue-500"></div>
                  <span className="text-sm">Pending</span>
                </div>
                <span className="font-semibold">{complianceSummary.pending}</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-red-500"></div>
                  <span className="text-sm">Overdue</span>
                </div>
                <span className="font-semibold">{complianceSummary.overdue}</span>
              </div>

              {/* Simple bar visualization */}
              <div className="mt-4 h-4 rounded-full bg-muted overflow-hidden flex">
                <div 
                  className="bg-green-500 h-full" 
                  style={{ width: `${(complianceSummary.onTime / 178) * 100}%` }}
                ></div>
                <div 
                  className="bg-yellow-500 h-full" 
                  style={{ width: `${(complianceSummary.delayed / 178) * 100}%` }}
                ></div>
                <div 
                  className="bg-blue-500 h-full" 
                  style={{ width: `${(complianceSummary.pending / 178) * 100}%` }}
                ></div>
                <div 
                  className="bg-red-500 h-full" 
                  style={{ width: `${(complianceSummary.overdue / 178) * 100}%` }}
                ></div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Monthly Trend */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              Monthly Trend
            </CardTitle>
            <CardDescription>Tasks completed vs pending over time</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {monthlyTrend.map((month, index) => (
                <div key={index} className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground w-12">{month.month}</span>
                    <div className="flex-1 mx-4">
                      <div className="flex h-4 rounded-full overflow-hidden bg-muted">
                        <div 
                          className="bg-green-500 h-full transition-all"
                          style={{ width: `${(month.completed / (month.completed + month.pending)) * 100}%` }}
                        ></div>
                        <div 
                          className="bg-yellow-500 h-full transition-all"
                          style={{ width: `${(month.pending / (month.completed + month.pending)) * 100}%` }}
                        ></div>
                      </div>
                    </div>
                    <span className="text-sm font-medium w-16 text-right">
                      {month.completed}/{month.completed + month.pending}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex gap-4 mt-4 text-xs text-muted-foreground">
              <div className="flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-green-500"></div>
                Completed
              </div>
              <div className="flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-yellow-500"></div>
                Pending
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Client Activity Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Top Client Activity
          </CardTitle>
          <CardDescription>Clients ranked by filing activity and compliance rate</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-3 px-4 font-medium text-muted-foreground">Client Name</th>
                  <th className="text-center py-3 px-4 font-medium text-muted-foreground">Filings</th>
                  <th className="text-center py-3 px-4 font-medium text-muted-foreground">Compliance Rate</th>
                  <th className="text-right py-3 px-4 font-medium text-muted-foreground">Status</th>
                </tr>
              </thead>
              <tbody>
                {clientActivity.map((client, index) => (
                  <tr key={index} className="border-b last:border-0 hover:bg-muted/50">
                    <td className="py-3 px-4 font-medium">{client.name}</td>
                    <td className="py-3 px-4 text-center">{client.filings}</td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <div className="w-16 h-2 rounded-full bg-muted overflow-hidden">
                          <div 
                            className={`h-full ${client.compliance >= 90 ? 'bg-green-500' : client.compliance >= 80 ? 'bg-yellow-500' : 'bg-red-500'}`}
                            style={{ width: `${client.compliance}%` }}
                          ></div>
                        </div>
                        <span className="text-sm">{client.compliance}%</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {client.compliance >= 90 ? (
                        <span className="inline-flex items-center gap-1 text-green-600 text-sm">
                          <CheckCircle2 className="h-4 w-4" />
                          Excellent
                        </span>
                      ) : client.compliance >= 80 ? (
                        <span className="inline-flex items-center gap-1 text-yellow-600 text-sm">
                          <Clock className="h-4 w-4" />
                          Good
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-red-600 text-sm">
                          <AlertCircle className="h-4 w-4" />
                          Needs Attention
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Quick Reports */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Quick Reports
          </CardTitle>
          <CardDescription>Generate common reports with one click</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Button variant="outline" className="h-auto py-4 flex flex-col items-center gap-2">
              <Calendar className="h-6 w-6" />
              <span>Monthly Summary</span>
            </Button>
            <Button variant="outline" className="h-auto py-4 flex flex-col items-center gap-2">
              <Users className="h-6 w-6" />
              <span>Client Report</span>
            </Button>
            <Button variant="outline" className="h-auto py-4 flex flex-col items-center gap-2">
              <BarChart3 className="h-6 w-6" />
              <span>Compliance Report</span>
            </Button>
            <Button variant="outline" className="h-auto py-4 flex flex-col items-center gap-2">
              <TrendingUp className="h-6 w-6" />
              <span>Performance Report</span>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
