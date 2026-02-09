'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';

interface Plan {
  id: string;
  name: string;
  description: string;
  priceMonthly: number;
  priceYearly: number;
  limits: {
    clientsLimit: number;
    membersLimit: number;
    aiCreditsLimit: number;
    reconRunsLimit: number;
    storageGb: number;
  };
  features: {
    emailReminders: boolean;
    smsReminders: boolean;
    clientPortal: boolean;
    customBranding: boolean;
    apiAccess: boolean;
    advancedReports: boolean;
    whiteLabeling: boolean;
    prioritySupport: boolean;
    dedicatedManager: boolean;
  };
  popular?: boolean;
}

const PLANS: Plan[] = [
  {
    id: 'FREE',
    name: 'Free',
    description: 'Perfect for getting started',
    priceMonthly: 0,
    priceYearly: 0,
    limits: {
      clientsLimit: 5,
      membersLimit: 1,
      aiCreditsLimit: 10,
      reconRunsLimit: 5,
      storageGb: 1,
    },
    features: {
      emailReminders: true,
      smsReminders: false,
      clientPortal: false,
      customBranding: false,
      apiAccess: false,
      advancedReports: false,
      whiteLabeling: false,
      prioritySupport: false,
      dedicatedManager: false,
    },
  },
  {
    id: 'STARTER',
    name: 'Starter',
    description: 'For small practices',
    priceMonthly: 999,
    priceYearly: 9990,
    limits: {
      clientsLimit: 25,
      membersLimit: 3,
      aiCreditsLimit: 50,
      reconRunsLimit: 25,
      storageGb: 5,
    },
    features: {
      emailReminders: true,
      smsReminders: true,
      clientPortal: true,
      customBranding: false,
      apiAccess: false,
      advancedReports: false,
      whiteLabeling: false,
      prioritySupport: false,
      dedicatedManager: false,
    },
  },
  {
    id: 'PROFESSIONAL',
    name: 'Professional',
    description: 'For growing firms',
    priceMonthly: 2999,
    priceYearly: 29990,
    popular: true,
    limits: {
      clientsLimit: 100,
      membersLimit: 10,
      aiCreditsLimit: 200,
      reconRunsLimit: 100,
      storageGb: 25,
    },
    features: {
      emailReminders: true,
      smsReminders: true,
      clientPortal: true,
      customBranding: true,
      apiAccess: true,
      advancedReports: true,
      whiteLabeling: false,
      prioritySupport: true,
      dedicatedManager: false,
    },
  },
  {
    id: 'ENTERPRISE',
    name: 'Enterprise',
    description: 'For large organizations',
    priceMonthly: 5999,
    priceYearly: 59990,
    limits: {
      clientsLimit: 999999,
      membersLimit: 999999,
      aiCreditsLimit: 1000,
      reconRunsLimit: 999999,
      storageGb: 100,
    },
    features: {
      emailReminders: true,
      smsReminders: true,
      clientPortal: true,
      customBranding: true,
      apiAccess: true,
      advancedReports: true,
      whiteLabeling: true,
      prioritySupport: true,
      dedicatedManager: true,
    },
  },
];

export default function UpgradePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [currentPlan, setCurrentPlan] = useState<string>('FREE');
  const [loading, setLoading] = useState<string | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    // Fetch current plan
    fetch('/api/billing')
      .then((res) => res.json())
      .then((data) => {
        if (data.subscription) {
          setCurrentPlan(data.subscription.plan);
        }
      })
      .catch(console.error);

    // Pre-select plan from URL
    const planParam = searchParams.get('plan');
    if (planParam && PLANS.some((p) => p.id === planParam)) {
      // Plan exists, scroll to it
    }
  }, [searchParams]);

  async function handleSubscribe(planId: string) {
    if (planId === currentPlan) {
      toast({
        title: 'Already Subscribed',
        description: 'You are already on this plan',
      });
      return;
    }

    setLoading(planId);
    try {
      const res = await fetch('/api/billing/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan: planId,
          billingCycle,
        }),
      });

      const data = await res.json();

      if (res.ok) {
        if (planId === 'FREE') {
          toast({
            title: 'Plan Changed',
            description: 'You are now on the Free plan',
          });
          router.push('/dashboard/billing');
        } else {
          // For paid plans, redirect to payment (Razorpay integration)
          toast({
            title: 'Plan Selected',
            description: `Subscription to ${data.subscription.planName} initiated. ${data.subscription.status === 'TRIALING' ? 'Your 14-day trial has started!' : ''}`,
          });
          // In production, would open Razorpay checkout here
          router.push('/dashboard/billing');
        }
      } else {
        throw new Error(data.error || 'Failed to subscribe');
      }
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to process subscription',
        variant: 'destructive',
      });
    } finally {
      setLoading(null);
    }
  }

  function formatLimit(limit: number): string {
    if (limit >= 999999) return 'Unlimited';
    return limit.toLocaleString();
  }

  return (
    <div className="p-6 space-y-6">
      <div className="text-center">
        <h1 className="text-3xl font-bold">Choose Your Plan</h1>
        <p className="text-muted-foreground mt-2">
          Select the plan that best fits your practice
        </p>
      </div>

      {/* Billing Toggle */}
      <div className="flex justify-center">
        <div className="inline-flex items-center bg-gray-100 rounded-lg p-1">
          <button
            onClick={() => setBillingCycle('MONTHLY')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition ${
              billingCycle === 'MONTHLY'
                ? 'bg-white shadow text-gray-900'
                : 'text-gray-500'
            }`}
          >
            Monthly
          </button>
          <button
            onClick={() => setBillingCycle('YEARLY')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition ${
              billingCycle === 'YEARLY'
                ? 'bg-white shadow text-gray-900'
                : 'text-gray-500'
            }`}
          >
            Yearly
            <span className="ml-2 bg-green-100 text-green-800 text-xs px-2 py-0.5 rounded-full">
              Save 17%
            </span>
          </button>
        </div>
      </div>

      {/* Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mt-8">
        {PLANS.map((plan) => (
          <Card
            key={plan.id}
            className={`relative ${plan.popular ? 'border-blue-500 border-2' : ''} ${
              currentPlan === plan.id ? 'bg-gray-50' : ''
            }`}
          >
            {plan.popular && (
              <div className="absolute -top-3 left-1/2 transform -translate-x-1/2">
                <span className="bg-blue-500 text-white text-xs px-3 py-1 rounded-full">
                  Most Popular
                </span>
              </div>
            )}
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                {plan.name}
                {currentPlan === plan.id && (
                  <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded">
                    Current
                  </span>
                )}
              </CardTitle>
              <CardDescription>{plan.description}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <span className="text-3xl font-bold">
                  {plan.priceMonthly === 0
                    ? 'Free'
                    : `₹${(billingCycle === 'YEARLY' ? plan.priceYearly / 12 : plan.priceMonthly).toLocaleString()}`}
                </span>
                {plan.priceMonthly > 0 && (
                  <span className="text-muted-foreground">/month</span>
                )}
                {billingCycle === 'YEARLY' && plan.priceMonthly > 0 && (
                  <div className="text-sm text-muted-foreground">
                    Billed ₹{plan.priceYearly.toLocaleString()}/year
                  </div>
                )}
              </div>

              <Button
                onClick={() => handleSubscribe(plan.id)}
                disabled={loading !== null}
                className="w-full"
                variant={plan.popular ? 'default' : 'outline'}
              >
                {loading === plan.id ? (
                  'Processing...'
                ) : currentPlan === plan.id ? (
                  'Current Plan'
                ) : (
                  `Get ${plan.name}`
                )}
              </Button>

              <div className="space-y-2 pt-4 border-t">
                <div className="font-medium text-sm">Limits:</div>
                <ul className="text-sm space-y-1 text-muted-foreground">
                  <li>{formatLimit(plan.limits.clientsLimit)} clients</li>
                  <li>{formatLimit(plan.limits.membersLimit)} team members</li>
                  <li>{formatLimit(plan.limits.aiCreditsLimit)} AI credits/mo</li>
                  <li>{formatLimit(plan.limits.reconRunsLimit)} reconciliations/mo</li>
                  <li>{plan.limits.storageGb} GB storage</li>
                </ul>
              </div>

              <div className="space-y-2 pt-4 border-t">
                <div className="font-medium text-sm">Features:</div>
                <ul className="text-sm space-y-1">
                  {Object.entries(plan.features).map(([feature, enabled]) => (
                    <li
                      key={feature}
                      className={enabled ? 'text-foreground' : 'text-muted-foreground line-through'}
                    >
                      {enabled ? '✓' : '✗'}{' '}
                      {feature
                        .replace(/([A-Z])/g, ' $1')
                        .replace(/^./, (s) => s.toUpperCase())
                        .trim()}
                    </li>
                  ))}
                </ul>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* FAQ / Support */}
      <div className="text-center mt-8">
        <p className="text-muted-foreground">
          Need a custom plan?{' '}
          <a href="mailto:support@example.com" className="text-blue-600 hover:underline">
            Contact us
          </a>
        </p>
      </div>
    </div>
  );
}
