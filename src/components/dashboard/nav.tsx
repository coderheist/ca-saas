// ===========================================
// Dashboard Navigation - Professional Sidebar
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
  ChevronRight,
  Building2,
} from 'lucide-react';

interface NavItem {
  title: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  requiredRoles?: string[];
  badge?: number;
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
    title: 'Compliance',
    href: '/dashboard/compliance',
    icon: Calendar,
  },
  {
    title: 'GST Returns',
    href: '/dashboard/gst-returns',
    icon: FileText,
  },
  {
    title: 'Reconciliation',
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

  const isActive = (href: string) => {
    if (href === '/dashboard') {
      return pathname === href;
    }
    return pathname === href || pathname.startsWith(href + '/');
  };

  return (
    <aside className="w-64 bg-sidebar flex flex-col border-r border-sidebar-border">
      {/* Logo */}
      <div className="h-16 flex items-center px-6 border-b border-sidebar-border">
        <Link href="/dashboard" className="flex items-center space-x-3">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-primary to-blue-600 flex items-center justify-center shadow-md">
            <span className="text-lg font-bold text-white">C</span>
          </div>
          <span className="text-xl font-bold text-sidebar-foreground tracking-tight">
            CAFlow
          </span>
        </Link>
      </div>

      {/* Firm Selector */}
      <div className="px-4 py-4 border-b border-sidebar-border">
        <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg bg-sidebar-accent/50 hover:bg-sidebar-accent transition-colors cursor-pointer">
          <div className="h-8 w-8 rounded-lg bg-primary/20 flex items-center justify-center">
            <Building2 className="h-4 w-4 text-primary-foreground/80" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-sidebar-foreground truncate">
              {user.firmName || 'No Firm'}
            </p>
            <p className="text-xs text-sidebar-foreground/60 capitalize">
              {user.firmRole?.replace('_', ' ').toLowerCase() || 'Member'}
            </p>
          </div>
          <ChevronRight className="h-4 w-4 text-sidebar-foreground/40" />
        </div>
      </div>

      {/* Main Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto scrollbar-thin">
        <p className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/40">
          Main Menu
        </p>
        {filterByRole(navItems).map((item) => {
          const active = isActive(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150',
                active
                  ? 'bg-primary text-white shadow-md'
                  : 'text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent'
              )}
            >
              <Icon className={cn('h-5 w-5', active ? 'text-white' : 'text-sidebar-foreground/60')} />
              <span className="flex-1">{item.title}</span>
              {item.badge && item.badge > 0 && (
                <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-red-500 text-white">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Bottom Navigation */}
      <div className="border-t border-sidebar-border px-3 py-4 space-y-1">
        <p className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/40">
          Settings
        </p>
        {filterByRole(bottomNavItems).map((item) => {
          const active = isActive(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-150',
                active
                  ? 'bg-primary text-white shadow-md'
                  : 'text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent'
              )}
            >
              <Icon className={cn('h-5 w-5', active ? 'text-white' : 'text-sidebar-foreground/60')} />
              {item.title}
            </Link>
          );
        })}
      </div>
    </aside>
  );
}
