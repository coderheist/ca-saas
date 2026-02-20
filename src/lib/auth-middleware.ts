// ===========================================
// Role-Based Access Control (RBAC) Middleware
// ===========================================
// Protects routes and API endpoints based on user roles
// Enforces firm-level data isolation (multi-tenancy)
// ===========================================

import { getServerSession } from '@/lib/auth';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Define FirmRole locally to avoid Prisma import issues
type FirmRole = 'CA_OWNER' | 'CA_PARTNER' | 'CA_STAFF' | 'BUSINESS_CLIENT';

// Define permission levels for each role
const ROLE_HIERARCHY: Record<FirmRole, number> = {
  CA_OWNER: 100,
  CA_PARTNER: 80,
  CA_STAFF: 50,
  BUSINESS_CLIENT: 20,
};

// Define which roles can access which features
const FEATURE_PERMISSIONS: Record<string, FirmRole[]> = {
  // Firm management
  'firm.settings': ['CA_OWNER'],
  'firm.billing': ['CA_OWNER'],
  'firm.delete': ['CA_OWNER'],
  'firm.members.manage': ['CA_OWNER', 'CA_PARTNER'],
  'firm.members.view': ['CA_OWNER', 'CA_PARTNER', 'CA_STAFF'],

  // Client management
  'clients.create': ['CA_OWNER', 'CA_PARTNER', 'CA_STAFF'],
  'clients.view': ['CA_OWNER', 'CA_PARTNER', 'CA_STAFF', 'BUSINESS_CLIENT'],
  'clients.edit': ['CA_OWNER', 'CA_PARTNER', 'CA_STAFF'],
  'clients.delete': ['CA_OWNER', 'CA_PARTNER'],

  // Compliance
  'compliance.view': ['CA_OWNER', 'CA_PARTNER', 'CA_STAFF', 'BUSINESS_CLIENT'],
  'compliance.manage': ['CA_OWNER', 'CA_PARTNER', 'CA_STAFF'],

  // GST
  'gst.returns.view': ['CA_OWNER', 'CA_PARTNER', 'CA_STAFF', 'BUSINESS_CLIENT'],
  'gst.returns.manage': ['CA_OWNER', 'CA_PARTNER', 'CA_STAFF'],
  'gst.reconciliation': ['CA_OWNER', 'CA_PARTNER', 'CA_STAFF'],

  // Notices
  'notices.view': ['CA_OWNER', 'CA_PARTNER', 'CA_STAFF', 'BUSINESS_CLIENT'],
  'notices.manage': ['CA_OWNER', 'CA_PARTNER', 'CA_STAFF'],
  'notices.ai': ['CA_OWNER', 'CA_PARTNER', 'CA_STAFF'],

  // Reports
  'reports.view': ['CA_OWNER', 'CA_PARTNER', 'CA_STAFF'],
  'reports.export': ['CA_OWNER', 'CA_PARTNER'],

  // AI features
  'ai.use': ['CA_OWNER', 'CA_PARTNER', 'CA_STAFF'],

  // Bulk Import
  'imports.view': ['CA_OWNER', 'CA_PARTNER', 'CA_STAFF'],
  'imports.upload': ['CA_OWNER', 'CA_PARTNER', 'CA_STAFF'],
  'imports.preview': ['CA_OWNER', 'CA_PARTNER', 'CA_STAFF'],
  'imports.confirm': ['CA_OWNER', 'CA_PARTNER'],
  'imports.cancel': ['CA_OWNER', 'CA_PARTNER', 'CA_STAFF'],
};

export type Permission = keyof typeof FEATURE_PERMISSIONS;

// Check if a role has a specific permission
export function hasPermission(role: FirmRole | null, permission: Permission): boolean {
  if (!role) return false;
  const allowedRoles = FEATURE_PERMISSIONS[permission];
  return allowedRoles?.includes(role) ?? false;
}

// Check if a role meets minimum level
export function hasMinimumRole(userRole: FirmRole | null, requiredRole: FirmRole): boolean {
  if (!userRole) return false;
  return ROLE_HIERARCHY[userRole] >= ROLE_HIERARCHY[requiredRole];
}

// Get all permissions for a role
export function getRolePermissions(role: FirmRole): Permission[] {
  return Object.entries(FEATURE_PERMISSIONS)
    .filter(([_, roles]) => roles.includes(role))
    .map(([permission]) => permission as Permission);
}

// ===========================================
// Higher-order function for protected API routes
// ===========================================

interface AuthContext {
  userId: string;
  email: string;
  firmId: string;
  firmRole: FirmRole;
  firmName: string;
}

type ProtectedHandler<T = unknown> = (
  request: NextRequest,
  context: { params: T; auth: AuthContext }
) => Promise<NextResponse>;

interface ProtectOptions {
  requiredRole?: FirmRole;
  requiredPermission?: Permission;
  allowNoFirm?: boolean; // For onboarding routes
}

export function withAuth<T = unknown>(
  handler: ProtectedHandler<T>,
  options: ProtectOptions = {}
) {
  return async (request: NextRequest, context: { params: T }) => {
    try {
      const session = await getServerSession();

      // Check if user is authenticated
      if (!session?.user?.id) {
        return NextResponse.json(
          { error: 'Unauthorized', message: 'Please sign in to continue' },
          { status: 401 }
        );
      }

      // Check if user has a firm (unless allowNoFirm is true)
      if (!options.allowNoFirm && !session.user.firmId) {
        return NextResponse.json(
          { error: 'NoFirm', message: 'Please create or join a firm first' },
          { status: 403 }
        );
      }

      // Check minimum role requirement
      if (options.requiredRole) {
        if (!hasMinimumRole(session.user.firmRole, options.requiredRole)) {
          return NextResponse.json(
            { error: 'Forbidden', message: 'Insufficient permissions' },
            { status: 403 }
          );
        }
      }

      // Check specific permission
      if (options.requiredPermission) {
        if (!hasPermission(session.user.firmRole, options.requiredPermission)) {
          return NextResponse.json(
            { error: 'Forbidden', message: 'You do not have permission to perform this action' },
            { status: 403 }
          );
        }
      }

      // Create auth context
      const authContext: AuthContext = {
        userId: session.user.id,
        email: session.user.email,
        firmId: session.user.firmId!,
        firmRole: session.user.firmRole!,
        firmName: session.user.firmName!,
      };

      // Call the handler with auth context
      return handler(request, { params: context.params, auth: authContext });
    } catch (error) {
      console.error('Auth middleware error:', error);
      return NextResponse.json(
        { error: 'InternalError', message: 'Authentication failed' },
        { status: 500 }
      );
    }
  };
}

// ===========================================
// Middleware for page protection
// ===========================================

// Routes that don't require authentication
const PUBLIC_ROUTES = [
  '/',
  '/login',
  '/signup',
  '/pricing',
  '/about',
  '/contact',
  '/privacy',
  '/terms',
];

// Routes that require authentication but not a firm
const AUTH_ONLY_ROUTES = ['/onboarding', '/join-firm'];

// Routes accessible only to specific roles
const ROLE_PROTECTED_ROUTES: Record<string, FirmRole> = {
  '/settings/billing': 'CA_OWNER',
  '/settings/team': 'CA_PARTNER',
};

export async function authMiddleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow public routes
  if (PUBLIC_ROUTES.some((route) => pathname === route || pathname.startsWith(route + '/'))) {
    return NextResponse.next();
  }

  // Allow API routes to handle their own auth
  if (pathname.startsWith('/api/')) {
    return NextResponse.next();
  }

  // Allow static files
  if (
    pathname.startsWith('/_next/') ||
    pathname.startsWith('/static/') ||
    pathname.includes('.')
  ) {
    return NextResponse.next();
  }

  const session = await getServerSession();

  // Check authentication
  if (!session?.user) {
    const signInUrl = new URL('/login', request.url);
    signInUrl.searchParams.set('callbackUrl', pathname);
    return NextResponse.redirect(signInUrl);
  }

  // Allow auth-only routes without firm check
  if (AUTH_ONLY_ROUTES.some((route) => pathname.startsWith(route))) {
    return NextResponse.next();
  }

  // Redirect to onboarding if no firm
  if (!session.user.firmId) {
    return NextResponse.redirect(new URL('/onboarding', request.url));
  }

  // Check role-protected routes
  for (const [route, requiredRole] of Object.entries(ROLE_PROTECTED_ROUTES)) {
    if (pathname.startsWith(route)) {
      if (!hasMinimumRole(session.user.firmRole, requiredRole)) {
        return NextResponse.redirect(new URL('/dashboard', request.url));
      }
    }
  }

  return NextResponse.next();
}
