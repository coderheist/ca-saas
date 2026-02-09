// ===========================================
// Dashboard - Audit Logs Page
// ===========================================
// Read-only audit log viewer (CA_OWNER, CA_ADMIN only)
// ===========================================

import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Audit Logs | CA SaaS',
  description: 'View system audit logs and activity trails',
};

export default function AuditLogsPage() {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Audit Logs</h1>
          <p className="mt-1 text-sm text-gray-500">
            Track all system activities and changes for compliance and security
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            className="inline-flex items-center px-4 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
          >
            <svg className="mr-2 -ml-1 h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Export
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* Date Range */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Date Range
            </label>
            <select className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm">
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="custom">Custom range</option>
            </select>
          </div>

          {/* Category Filter */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Category
            </label>
            <select className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm">
              <option value="">All Categories</option>
              <option value="AUTH">Authentication</option>
              <option value="CLIENT">Client Management</option>
              <option value="TASK">Task Management</option>
              <option value="GST">GST Returns</option>
              <option value="NOTICE">Notices</option>
              <option value="BILLING">Billing</option>
              <option value="SECURITY">Security</option>
            </select>
          </div>

          {/* Severity Filter */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Severity
            </label>
            <select className="block w-full rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 sm:text-sm">
              <option value="">All Severities</option>
              <option value="INFO">Info</option>
              <option value="WARNING">Warning</option>
              <option value="CRITICAL">Critical</option>
            </select>
          </div>

          {/* Search */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Search
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <svg className="h-4 w-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <input
                type="text"
                placeholder="Search logs..."
                className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <StatsCard
          title="Total Events"
          value="12,847"
          change="+2.5%"
          trend="up"
        />
        <StatsCard
          title="Critical Events"
          value="23"
          change="+8"
          trend="up"
          variant="danger"
        />
        <StatsCard
          title="Active Users"
          value="18"
          change="0"
          trend="neutral"
        />
        <StatsCard
          title="API Calls (24h)"
          value="3,291"
          change="-5.2%"
          trend="down"
        />
      </div>

      {/* Audit Log Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
          <h3 className="text-sm font-medium text-gray-900">Recent Activity</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Timestamp
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Action
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  User
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Entity
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Severity
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Details
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {/* Placeholder rows */}
              <AuditLogRow
                timestamp="2024-01-15 14:32:15"
                action="CLIENT_CREATED"
                user="Admin User"
                entity="Client: ABC Corp"
                severity="INFO"
              />
              <AuditLogRow
                timestamp="2024-01-15 14:30:22"
                action="TASK_ASSIGNED"
                user="Manager User"
                entity="Task: GST Filing Q4"
                severity="INFO"
              />
              <AuditLogRow
                timestamp="2024-01-15 14:28:45"
                action="RATE_LIMIT_HIT"
                user="API User"
                entity="System"
                severity="WARNING"
              />
              <AuditLogRow
                timestamp="2024-01-15 14:25:11"
                action="LOGIN_FAILED"
                user="Unknown"
                entity="IP: 192.168.1.100"
                severity="CRITICAL"
              />
              <AuditLogRow
                timestamp="2024-01-15 14:22:33"
                action="DOCUMENT_UPLOADED"
                user="Staff User"
                entity="Document: Invoice.pdf"
                severity="INFO"
              />
            </tbody>
          </table>
        </div>
        
        {/* Pagination */}
        <div className="px-4 py-3 border-t border-gray-200 flex items-center justify-between bg-gray-50">
          <div className="text-sm text-gray-500">
            Showing 1-50 of 12,847 events
          </div>
          <div className="flex gap-2">
            <button className="px-3 py-1 border border-gray-300 rounded-md text-sm bg-white hover:bg-gray-50 disabled:opacity-50" disabled>
              Previous
            </button>
            <button className="px-3 py-1 border border-gray-300 rounded-md text-sm bg-white hover:bg-gray-50">
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Quick Links */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <QuickLinkCard
          title="User Activity Report"
          description="View detailed activity logs for specific users"
          href="/dashboard/audit/users"
        />
        <QuickLinkCard
          title="Entity Audit Trail"
          description="Track changes to specific clients, tasks, or records"
          href="/dashboard/audit/entities"
        />
        <QuickLinkCard
          title="Security Events"
          description="Review login attempts, rate limits, and security alerts"
          href="/dashboard/audit/security"
        />
      </div>
    </div>
  );
}

// ===========================================
// Components
// ===========================================

interface StatsCardProps {
  title: string;
  value: string;
  change: string;
  trend: 'up' | 'down' | 'neutral';
  variant?: 'default' | 'danger';
}

function StatsCard({ title, value, change, trend, variant = 'default' }: StatsCardProps) {
  const trendColor = trend === 'up' 
    ? (variant === 'danger' ? 'text-red-600' : 'text-green-600')
    : trend === 'down' 
    ? 'text-red-600' 
    : 'text-gray-500';

  return (
    <div className="bg-white rounded-lg shadow p-4">
      <p className="text-sm font-medium text-gray-500">{title}</p>
      <div className="mt-2 flex items-baseline gap-2">
        <p className={`text-2xl font-semibold ${variant === 'danger' ? 'text-red-600' : 'text-gray-900'}`}>
          {value}
        </p>
        <span className={`text-sm ${trendColor}`}>{change}</span>
      </div>
    </div>
  );
}

interface AuditLogRowProps {
  timestamp: string;
  action: string;
  user: string;
  entity: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
}

function AuditLogRow({ timestamp, action, user, entity, severity }: AuditLogRowProps) {
  const severityStyles = {
    INFO: 'bg-blue-100 text-blue-800',
    WARNING: 'bg-yellow-100 text-yellow-800',
    CRITICAL: 'bg-red-100 text-red-800',
  };

  return (
    <tr className="hover:bg-gray-50">
      <td className="px-4 py-3 text-sm text-gray-500 whitespace-nowrap">
        {timestamp}
      </td>
      <td className="px-4 py-3 text-sm font-medium text-gray-900 whitespace-nowrap">
        {action.replace(/_/g, ' ')}
      </td>
      <td className="px-4 py-3 text-sm text-gray-500 whitespace-nowrap">
        {user}
      </td>
      <td className="px-4 py-3 text-sm text-gray-500 whitespace-nowrap">
        {entity}
      </td>
      <td className="px-4 py-3 whitespace-nowrap">
        <span className={`inline-flex px-2 py-1 text-xs font-medium rounded-full ${severityStyles[severity]}`}>
          {severity}
        </span>
      </td>
      <td className="px-4 py-3 text-sm">
        <button className="text-indigo-600 hover:text-indigo-900">
          View
        </button>
      </td>
    </tr>
  );
}

interface QuickLinkCardProps {
  title: string;
  description: string;
  href: string;
}

function QuickLinkCard({ title, description, href }: QuickLinkCardProps) {
  return (
    <a
      href={href}
      className="block bg-white rounded-lg shadow p-4 hover:shadow-md transition-shadow"
    >
      <h3 className="text-sm font-medium text-gray-900">{title}</h3>
      <p className="mt-1 text-sm text-gray-500">{description}</p>
      <div className="mt-3 flex items-center text-indigo-600 text-sm font-medium">
        View
        <svg className="ml-1 h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
        </svg>
      </div>
    </a>
  );
}
