'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';

interface Subscription {
  id: string;
  plan: string;
  planName: string;
  status: string;
  billingCycle: string;
  pricePerMonth: number;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  trialEndsAt: string | null;
  cancelledAt: string | null;
}

interface UsageMetric {
  used: number;
  limit: number;
  percentage: number;
}

interface BillingData {
  subscription: Subscription;
  usage: {
    clients: UsageMetric;
    members: UsageMetric;
    aiCredits: UsageMetric;
    reconciliations: UsageMetric;
  };
  features: Record<string, boolean>;
  limits: Record<string, number>;
  warnings: string[];
}

export default function BillingPage() {
  const router = useRouter();
  const [billingData, setBillingData] = useState<BillingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    fetchBillingData();
  }, []);

  async function fetchBillingData() {
    setLoading(true);
    try {
      const res = await fetch('/api/billing');
      if (res.ok) {
        const data = await res.json();
        setBillingData(data);
      } else {
        throw new Error('Failed to fetch billing data');
      }
    } catch (error) {
      console.error('Failed to fetch billing data:', error);
      toast({
        title: 'Error',
        description: 'Failed to load billing information',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleCancel() {
    if (!confirm('Are you sure you want to cancel your subscription?')) {
      return;
    }

    setCancelling(true);
    try {
      const res = await fetch('/api/billing/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'User requested cancellation' }),
      });

      if (res.ok) {
        toast({
          title: 'Subscription Cancelled',
          description: 'You will have access until the end of your billing period',
        });
        fetchBillingData();
      } else {
        throw new Error('Failed to cancel subscription');
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to cancel subscription',
        variant: 'destructive',
      });
    } finally {
      setCancelling(false);
    }
  }

  async function handleReactivate() {
    try {
      const res = await fetch('/api/billing/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reactivate: true }),
      });

      if (res.ok) {
        toast({
          title: 'Subscription Reactivated',
          description: 'Your subscription has been reactivated',
        });
        fetchBillingData();
      } else {
        throw new Error('Failed to reactivate subscription');
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to reactivate subscription',
        variant: 'destructive',
      });
    }
  }

  function getStatusBadge(status: string) {
    const colors: Record<string, string> = {
      ACTIVE: 'bg-green-100 text-green-800',
      TRIALING: 'bg-blue-100 text-blue-800',
      PAST_DUE: 'bg-yellow-100 text-yellow-800',
      CANCELLED: 'bg-red-100 text-red-800',
    };
    return colors[status] || 'bg-gray-100 text-gray-800';
  }

  function getProgressColor(percentage: number) {
    if (percentage >= 90) return 'bg-red-500';
    if (percentage >= 70) return 'bg-yellow-500';
    return 'bg-blue-500';
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900"></div>
      </div>
    );
  }

  if (!billingData) {
    return (
      <div className="p-6">
        <p className="text-red-500">Failed to load billing information</p>
      </div>
    );
  }

  const { subscription, usage, features, warnings } = billingData;

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold">Billing & Subscription</h1>
          <p className="text-muted-foreground">
            Manage your subscription and view usage
          </p>
        </div>
        {subscription.plan !== 'ENTERPRISE' && (
          <Button onClick={() => router.push('/dashboard/billing/upgrade')}>
            Upgrade Plan
          </Button>
        )}
      </div>

      {/* Warnings */}
      {warnings.length > 0 && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
          <h3 className="font-medium text-yellow-800">Attention Required</h3>
          <ul className="mt-2 text-sm text-yellow-700 list-disc list-inside space-y-1">
            {warnings.map((warning, i) => (
              <li key={i}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Current Plan */}
      <Card>
        <CardHeader>
          <div className="flex justify-between items-start">
            <div>
              <CardTitle className="text-xl">{subscription.planName}</CardTitle>
              <CardDescription>
                {subscription.billingCycle.toLowerCase()} billing
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <span className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusBadge(subscription.status)}`}>
                {subscription.status}
              </span>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <div className="text-sm text-muted-foreground">Price</div>
              <div className="text-2xl font-bold">
                {subscription.pricePerMonth === 0 ? 'Free' : `₹${subscription.pricePerMonth.toLocaleString()}/mo`}
              </div>
            </div>
            <div>
              <div className="text-sm text-muted-foreground">Current Period</div>
              <div className="font-medium">
                {new Date(subscription.currentPeriodStart).toLocaleDateString()} - {new Date(subscription.currentPeriodEnd).toLocaleDateString()}
              </div>
            </div>
            {subscription.trialEndsAt && subscription.status === 'TRIALING' && (
              <div>
                <div className="text-sm text-muted-foreground">Trial Ends</div>
                <div className="font-medium text-blue-600">
                  {new Date(subscription.trialEndsAt).toLocaleDateString()}
                </div>
              </div>
            )}
            {subscription.cancelledAt && (
              <div>
                <div className="text-sm text-muted-foreground">Cancelled On</div>
                <div className="font-medium text-red-600">
                  {new Date(subscription.cancelledAt).toLocaleDateString()}
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 flex gap-2">
            {subscription.status === 'CANCELLED' ? (
              <Button onClick={handleReactivate} variant="default">
                Reactivate Subscription
              </Button>
            ) : subscription.plan !== 'FREE' && (
              <Button
                onClick={handleCancel}
                variant="outline"
                disabled={cancelling}
                className="text-red-600 hover:text-red-700"
              >
                {cancelling ? 'Cancelling...' : 'Cancel Subscription'}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Usage */}
      <Card>
        <CardHeader>
          <CardTitle>Usage This Period</CardTitle>
          <CardDescription>
            Track your resource consumption
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {Object.entries(usage).map(([key, metric]) => (
              <div key={key}>
                <div className="flex justify-between mb-1">
                  <span className="text-sm font-medium capitalize">
                    {key.replace(/([A-Z])/g, ' $1').trim()}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {metric.used} / {metric.limit === 999999 ? '∞' : metric.limit}
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full ${getProgressColor(metric.percentage)}`}
                    style={{ width: `${Math.min(100, metric.percentage)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Features */}
      <Card>
        <CardHeader>
          <CardTitle>Plan Features</CardTitle>
          <CardDescription>
            Features included in your current plan
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {Object.entries(features).map(([feature, enabled]) => (
              <div key={feature} className="flex items-center gap-2">
                <div className={`w-4 h-4 rounded-full flex items-center justify-center ${enabled ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-400'}`}>
                  {enabled ? '✓' : '✗'}
                </div>
                <span className={`text-sm ${enabled ? 'text-foreground' : 'text-muted-foreground'}`}>
                  {feature
                    .replace(/([A-Z])/g, ' $1')
                    .replace(/^./, (str) => str.toUpperCase())
                    .trim()}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
