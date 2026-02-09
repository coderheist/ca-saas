'use client';

// ===========================================
// Notifications Page
// ===========================================

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Bell,
  CheckCircle2,
  AlertCircle,
  Clock,
  FileText,
  Users,
  Calendar,
  Settings,
  Check,
  Trash2,
} from 'lucide-react';

// ===========================================
// Types
// ===========================================

type NotificationType = 'info' | 'warning' | 'success' | 'error';

interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  actionUrl?: string;
}

// ===========================================
// Notification Icon Component
// ===========================================

function NotificationIcon({ type }: { type: NotificationType }) {
  const config = {
    info: { icon: Bell, color: 'text-blue-500 bg-blue-100' },
    warning: { icon: AlertCircle, color: 'text-yellow-500 bg-yellow-100' },
    success: { icon: CheckCircle2, color: 'text-green-500 bg-green-100' },
    error: { icon: AlertCircle, color: 'text-red-500 bg-red-100' },
  };

  const { icon: Icon, color } = config[type];

  return (
    <div className={`w-10 h-10 rounded-full flex items-center justify-center ${color}`}>
      <Icon className="h-5 w-5" />
    </div>
  );
}

// ===========================================
// Main Component
// ===========================================

export default function NotificationsPage() {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  // Mock notifications
  const [notifications, setNotifications] = useState<Notification[]>([
    {
      id: '1',
      type: 'warning',
      title: 'GSTR-3B Due Tomorrow',
      message: 'ABC Enterprises Pvt Ltd has GSTR-3B filing due tomorrow. Please review and file.',
      timestamp: '2026-02-04T10:30:00',
      read: false,
      actionUrl: '/dashboard/gst-returns',
    },
    {
      id: '2',
      type: 'error',
      title: 'Compliance Task Overdue',
      message: 'TDS Return for XYZ Trading Co is now overdue by 3 days.',
      timestamp: '2026-02-04T09:15:00',
      read: false,
      actionUrl: '/dashboard/compliance',
    },
    {
      id: '3',
      type: 'success',
      title: 'GST Reconciliation Complete',
      message: 'Reconciliation for Tech Solutions Ltd (Jan 2026) completed successfully with no mismatches.',
      timestamp: '2026-02-03T16:45:00',
      read: true,
      actionUrl: '/dashboard/gst-reconciliation',
    },
    {
      id: '4',
      type: 'info',
      title: 'New Client Added',
      message: 'Global Imports has been added to your client list by John Doe.',
      timestamp: '2026-02-03T14:20:00',
      read: true,
      actionUrl: '/dashboard/clients',
    },
    {
      id: '5',
      type: 'warning',
      title: 'Notice Response Deadline',
      message: 'IT Notice for ABC Enterprises requires response within 5 days.',
      timestamp: '2026-02-02T11:00:00',
      read: true,
      actionUrl: '/dashboard/notices',
    },
    {
      id: '6',
      type: 'info',
      title: 'Staff Assignment Updated',
      message: 'You have been assigned 3 new clients by the admin.',
      timestamp: '2026-02-01T09:30:00',
      read: true,
    },
  ]);

  const unreadCount = notifications.filter(n => !n.read).length;
  const filteredNotifications = filter === 'unread' 
    ? notifications.filter(n => !n.read)
    : notifications;

  const markAsRead = (id: string) => {
    setNotifications(prev =>
      prev.map(n => (n.id === id ? { ...n, read: true } : n))
    );
  };

  const markAllAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const deleteNotification = (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Notifications</h1>
          <p className="text-muted-foreground">
            {unreadCount > 0 ? `You have ${unreadCount} unread notifications` : 'All caught up!'}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={markAllAsRead} disabled={unreadCount === 0}>
            <Check className="mr-2 h-4 w-4" />
            Mark All Read
          </Button>
          <Button variant="outline">
            <Settings className="mr-2 h-4 w-4" />
            Settings
          </Button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-2">
        <Button
          variant={filter === 'all' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setFilter('all')}
        >
          All ({notifications.length})
        </Button>
        <Button
          variant={filter === 'unread' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setFilter('unread')}
        >
          Unread ({unreadCount})
        </Button>
      </div>

      {/* Notifications List */}
      <div className="space-y-4">
        {filteredNotifications.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <Bell className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold mb-2">No notifications</h3>
              <p className="text-muted-foreground">
                {filter === 'unread' ? 'You have no unread notifications' : 'You have no notifications yet'}
              </p>
            </CardContent>
          </Card>
        ) : (
          filteredNotifications.map((notification) => (
            <Card
              key={notification.id}
              className={`transition-colors ${!notification.read ? 'bg-primary/5 border-primary/20' : ''}`}
            >
              <CardContent className="py-4">
                <div className="flex gap-4">
                  <NotificationIcon type={notification.type} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className={`font-medium ${!notification.read ? 'text-foreground' : 'text-muted-foreground'}`}>
                          {notification.title}
                        </h4>
                        <p className="text-sm text-muted-foreground mt-1">
                          {notification.message}
                        </p>
                      </div>
                      <span className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatTimestamp(notification.timestamp)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-3">
                      {notification.actionUrl && (
                        <Button variant="outline" size="sm" asChild>
                          <a href={notification.actionUrl}>View Details</a>
                        </Button>
                      )}
                      {!notification.read && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => markAsRead(notification.id)}
                        >
                          <Check className="mr-1 h-3 w-3" />
                          Mark Read
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-muted-foreground hover:text-red-600"
                        onClick={() => deleteNotification(notification.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
