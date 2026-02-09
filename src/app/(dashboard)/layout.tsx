// ===========================================
// Dashboard Layout (Authenticated)
// ===========================================

import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { DashboardNav } from '@/components/dashboard/nav';
import { DashboardHeader } from '@/components/dashboard/header';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  if (!session?.user) {
    redirect('/login');
  }

  if (!session.user.firmId) {
    redirect('/onboarding');
  }

  return (
    <div className="flex min-h-screen">
      {/* Sidebar Navigation */}
      <DashboardNav user={session.user} />

      {/* Main Content */}
      <div className="flex-1 flex flex-col">
        <DashboardHeader user={session.user} />
        <main className="flex-1 p-6 bg-muted/30">{children}</main>
      </div>
    </div>
  );
}
