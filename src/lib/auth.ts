// ===========================================
// NextAuth v4 Configuration
// ===========================================
// Role-based authentication with firm-level multi-tenancy
// ===========================================

import { NextAuthOptions, getServerSession as getNextAuthServerSession } from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
import { PrismaAdapter } from '@next-auth/prisma-adapter';
import { prisma } from '@/lib/prisma';

// Define types locally
type FirmRole = 'CA_OWNER' | 'CA_PARTNER' | 'CA_STAFF' | 'BUSINESS_CLIENT';

// Extend the built-in types
declare module 'next-auth' {
  interface Session {
    user: {
      id: string;
      email: string;
      name: string | null;
      image: string | null;
      firmId: string | null;
      firmRole: FirmRole | null;
      firmName: string | null;
    };
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id: string;
    firmId: string | null;
    firmRole: FirmRole | null;
    firmName: string | null;
  }
}

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),
  secret: process.env.NEXTAUTH_SECRET,
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  pages: {
    signIn: '/login',
    signOut: '/login',
    error: '/login',
    newUser: '/onboarding',
  },
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID || '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
      allowDangerousEmailAccountLinking: true,
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      // Initial sign in
      if (user) {
        token.id = user.id;
        token.firmId = null;
        token.firmRole = null;
        token.firmName = null;
      }

      // Skip database calls if no user id
      if (!token.id || typeof token.id !== 'string') {
        return token;
      }

      // Try to fetch firm membership
      try {
        const membership = await prisma.firmMember.findFirst({
          where: {
            userId: token.id,
            isActive: true,
          },
          include: {
            firm: {
              select: {
                id: true,
                name: true,
              },
            },
          },
          orderBy: {
            createdAt: 'desc',
          },
        });

        if (membership) {
          token.firmId = membership.firmId;
          token.firmRole = membership.role as FirmRole;
          token.firmName = membership.firm.name;
        } else {
          // Check if user owns a firm
          const ownedFirm = await prisma.firm.findFirst({
            where: { ownerId: token.id },
            select: { id: true, name: true },
          });

          if (ownedFirm) {
            token.firmId = ownedFirm.id;
            token.firmRole = 'CA_OWNER' as FirmRole;
            token.firmName = ownedFirm.name;
          }
        }
      } catch {
        // Database not available - skip firm lookup
      }

      return token;
    },
    async session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.id as string;
        session.user.firmId = token.firmId as string | null;
        session.user.firmRole = token.firmRole as FirmRole | null;
        session.user.firmName = token.firmName as string | null;
      }
      return session;
    },
    async signIn() {
      return true;
    },
  },
};

// Helper to get server session
export async function getServerSession() {
  return await getNextAuthServerSession(authOptions);
}

// Alias for auth function (for compatibility)
export const auth = getServerSession;

// Helper to check if user has firm access
export async function requireFirm() {
  const session = await getServerSession();
  if (!session?.user?.firmId) {
    throw new Error('No firm associated with user');
  }
  return session;
}
