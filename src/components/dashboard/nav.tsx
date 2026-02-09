// ===========================================
// Dashboard Navigation Component
// ===========================================

'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import {
  LayoutDashboard,
  Users,
  Calendar,
  FileText,
  AlertCircle,
  Settings,
  CreditCard,
  BarChart3,
  FileSpreadsheet,
  Bell,
} from 'lucide-react';

interface NavItem {
  title: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  requiredRoles?: string[];
}

const navItems: NavItem[] = [
  {
    title: 'Dashboard',
    href: '/dashboard',
    icon: LayoutDashboard,
  },
  {
    title: 'Clients',
    href: '/dashboard/clients',
    icon: Users,
  },
  {
    title: 'Compliance Calendar',
    href: '/dashboard/compliance',
    icon: Calendar,
  },
  {
    title: 'GST Returns',
    href: '/dashboard/gst-returns',
    icon: FileText,
  },
  {
    title: 'GST Reconciliation',
    href: '/dashboard/gst-reconciliation',
    icon: FileSpreadsheet,
  },
  {
    title: 'Notices',
    href: '/dashboard/notices',
    icon: AlertCircle,
  },
  {
    title: 'Reports',
    href: '/dashboard/reports',
    icon: BarChart3,
    requiredRoles: ['CA_OWNER', 'CA_PARTNER', 'CA_STAFF'],
  },
];

const bottomNavItems: NavItem[] = [
  {
    title: 'Notifications',
    href: '/dashboard/notifications',
    icon: Bell,
  },
  {
    title: 'Billing',
    href: '/dashboard/settings/billing',
    icon: CreditCard,
    requiredRoles: ['CA_OWNER'],
  },
  {
    title: 'Settings',
    href: '/dashboard/settings',
    icon: Settings,
  },
];

interface DashboardNavProps {
  user: {
    firmName: string | null;
    firmRole: string | null;
  };
}

export function DashboardNav({ user }: DashboardNavProps) {
  const pathname = usePathname();

  const filterByRole = (items: NavItem[]) => {
    return items.filter((item) => {
      if (!item.requiredRoles) return true;
      return item.requiredRoles.includes(user.firmRole || '');
    });
  };

  return (
    <aside className="w-64 border-r bg-card flex flex-col">
      {/* Logo */}
      <div className="h-16 flex items-center px-6 border-b">
        <Link href="/dashboard" className="flex items-center space-x-2">
          <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center">
            <span className="text-xl font-bold text-primary-foreground">C</span>
          </div>
          <span className="text-xl font-bold">CAFlow AI</span>
        </Link>
      </div>

      {/* Firm Name */}
      <div className="px-6 py-4 border-b">
        <p className="text-xs text-muted-foreground uppercase tracking-wider">Firm</p>
        <p className="font-medium truncate">{user.firmName || 'No Firm'}</p>
      </div>

      {/* Main Navigation */}
      <nav className="flex-1 px-4 py-4 space-y-1 overflow-y-auto">
        {filterByRole(navItems).map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors',
                isActive
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              <Icon className="h-5 w-5" />
              {item.title}
            </Link>
          );
        })}
      </nav>

      {/* Bottom Navigation */}
      <div className="border-t px-4 py-4 space-y-1">
        {filterByRole(bottomNavItems).map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors',
                isActive
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              <Icon className="h-5 w-5" />
              {item.title}
            </Link>
          );
        })}
      </div>
    </aside>
  );
}
