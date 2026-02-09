'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';

interface CommunicationLog {
  id: string;
  type: string;
  channel: string;
  status: string;
  subject: string;
  sentAt: string;
  deliveredAt: string | null;
  failureReason: string | null;
  client: { id: string; legalName: string; email: string } | null;
  task: { id: string; name: string; dueDate: string } | null;
}

interface CommunicationSettings {
  defaultChannel: string;
  reminderDaysBeforeDue: number[];
  escalationDaysAfterDue: number[];
  quietHoursStart: number;
  quietHoursEnd: number;
  maxRemindersPerTask: number;
  enableAutomatedReminders: boolean;
  enableClientNotifications: boolean;
}

export default function CommunicationsPage() {
  const [communications, setCommunications] = useState<CommunicationLog[]>([]);
  const [settings, setSettings] = useState<CommunicationSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'history' | 'settings'>('history');
  const { toast } = useToast();

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    setLoading(true);
    try {
      const [commsRes, settingsRes] = await Promise.all([
        fetch('/api/communications'),
        fetch('/api/communications/settings'),
      ]);

      if (commsRes.ok) {
        const commsData = await commsRes.json();
        setCommunications(commsData.data || []);
      }

      if (settingsRes.ok) {
        const settingsData = await settingsRes.json();
        setSettings(settingsData);
      }
    } catch (error) {
      console.error('Failed to fetch data:', error);
      toast({
        title: 'Error',
        description: 'Failed to load communication data',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }

  async function updateSettings(updates: Partial<CommunicationSettings>) {
    try {
      const res = await fetch('/api/communications/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });

      if (res.ok) {
        const updatedSettings = await res.json();
        setSettings(updatedSettings);
        toast({
          title: 'Settings Updated',
          description: 'Communication settings have been saved',
        });
      } else {
        throw new Error('Failed to update settings');
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to save settings',
        variant: 'destructive',
      });
    }
  }

  function getStatusColor(status: string) {
    switch (status) {
      case 'DELIVERED': return 'bg-green-100 text-green-800';
      case 'SENT': return 'bg-blue-100 text-blue-800';
      case 'PENDING': return 'bg-yellow-100 text-yellow-800';
      case 'FAILED': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  }

  function getTypeIcon(type: string) {
    switch (type) {
      case 'REMINDER': return '🔔';
      case 'ESCALATION': return '⚠️';
      case 'CONFIRMATION': return '✅';
      case 'WELCOME': return '👋';
      default: return '📧';
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900"></div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold">Communication Center</h1>
          <p className="text-muted-foreground">
            Manage client communications and reminder settings
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b">
        <nav className="-mb-px flex space-x-8">
          <button
            onClick={() => setActiveTab('history')}
            className={`py-2 px-1 border-b-2 font-medium text-sm ${
              activeTab === 'history'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            Communication History
          </button>
          <button
            onClick={() => setActiveTab('settings')}
            className={`py-2 px-1 border-b-2 font-medium text-sm ${
              activeTab === 'settings'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            Settings
          </button>
        </nav>
      </div>

      {/* History Tab */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          {communications.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-muted-foreground">
                No communications sent yet
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {communications.map((comm) => (
                <Card key={comm.id}>
                  <CardContent className="py-4">
                    <div className="flex items-start justify-between">
                      <div className="flex items-start space-x-4">
                        <div className="text-2xl">{getTypeIcon(comm.type)}</div>
                        <div>
                          <div className="font-medium">{comm.subject}</div>
                          <div className="text-sm text-muted-foreground">
                            {comm.client?.legalName || 'Unknown Client'}
                            {comm.task && ` • ${comm.task.name}`}
                          </div>
                          <div className="text-xs text-muted-foreground mt-1">
                            Sent: {new Date(comm.sentAt).toLocaleString()}
                            {comm.deliveredAt && (
                              <> • Delivered: {new Date(comm.deliveredAt).toLocaleString()}</>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center space-x-2">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(comm.status)}`}>
                          {comm.status}
                        </span>
                        <span className="text-xs text-muted-foreground uppercase">
                          {comm.channel}
                        </span>
                      </div>
                    </div>
                    {comm.failureReason && (
                      <div className="mt-2 text-sm text-red-600">
                        Error: {comm.failureReason}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Settings Tab */}
      {activeTab === 'settings' && settings && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Reminder Schedule</CardTitle>
              <CardDescription>Configure when reminders are sent</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium">Days Before Due Date</label>
                <p className="text-xs text-muted-foreground mb-2">
                  Send reminders this many days before the due date
                </p>
                <div className="flex gap-2">
                  {settings.reminderDaysBeforeDue.map((day, i) => (
                    <span key={i} className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm">
                      {day} {day === 1 ? 'day' : 'days'}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-sm font-medium">Escalation Schedule</label>
                <p className="text-xs text-muted-foreground mb-2">
                  Send escalations this many days after the due date
                </p>
                <div className="flex gap-2">
                  {settings.escalationDaysAfterDue.map((day, i) => (
                    <span key={i} className="px-3 py-1 bg-red-100 text-red-800 rounded-full text-sm">
                      {day} {day === 1 ? 'day' : 'days'}
                    </span>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Notification Preferences</CardTitle>
              <CardDescription>Control how notifications are sent</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-medium">Automated Reminders</div>
                  <div className="text-sm text-muted-foreground">
                    Automatically send reminders based on schedule
                  </div>
                </div>
                <Button
                  variant={settings.enableAutomatedReminders ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => updateSettings({ enableAutomatedReminders: !settings.enableAutomatedReminders })}
                >
                  {settings.enableAutomatedReminders ? 'Enabled' : 'Disabled'}
                </Button>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-medium">Client Notifications</div>
                  <div className="text-sm text-muted-foreground">
                    Send notifications directly to clients
                  </div>
                </div>
                <Button
                  variant={settings.enableClientNotifications ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => updateSettings({ enableClientNotifications: !settings.enableClientNotifications })}
                >
                  {settings.enableClientNotifications ? 'Enabled' : 'Disabled'}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Quiet Hours</CardTitle>
              <CardDescription>Block notifications during off hours</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium">Start</label>
                  <select
                    value={settings.quietHoursStart}
                    onChange={(e) => updateSettings({ quietHoursStart: parseInt(e.target.value) })}
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 p-2 border"
                  >
                    {Array.from({ length: 24 }, (_, i) => (
                      <option key={i} value={i}>
                        {i.toString().padStart(2, '0')}:00
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium">End</label>
                  <select
                    value={settings.quietHoursEnd}
                    onChange={(e) => updateSettings({ quietHoursEnd: parseInt(e.target.value) })}
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 p-2 border"
                  >
                    {Array.from({ length: 24 }, (_, i) => (
                      <option key={i} value={i}>
                        {i.toString().padStart(2, '0')}:00
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                No notifications will be sent between {settings.quietHoursStart}:00 and {settings.quietHoursEnd}:00
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Limits</CardTitle>
              <CardDescription>Configure communication limits</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="text-sm font-medium">Max Reminders Per Task</label>
                <select
                  value={settings.maxRemindersPerTask}
                  onChange={(e) => updateSettings({ maxRemindersPerTask: parseInt(e.target.value) })}
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 p-2 border"
                >
                  {[3, 5, 7, 10].map((n) => (
                    <option key={n} value={n}>{n} reminders</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium">Default Channel</label>
                <select
                  value={settings.defaultChannel}
                  onChange={(e) => updateSettings({ defaultChannel: e.target.value })}
                  className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 p-2 border"
                >
                  <option value="EMAIL">Email</option>
                  <option value="SMS">SMS</option>
                  <option value="WHATSAPP">WhatsApp</option>
                </select>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
