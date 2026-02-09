// ===========================================
// Root Layout
// ===========================================

import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { Providers } from '@/components/providers';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXTAUTH_URL || 'http://localhost:3000'),
  title: {
    default: 'CAFlow AI - Compliance Automation for CAs',
    template: '%s | CAFlow AI',
  },
  description:
    'Automate GST reconciliation, compliance tracking, and notice management for Chartered Accountants. Save 60% time on routine compliance tasks.',
  keywords: [
    'CA software',
    'GST reconciliation',
    'compliance management',
    'chartered accountant',
    'tax compliance',
    'notice management',
    'India',
  ],
  authors: [{ name: 'CAFlow AI' }],
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: 'https://caflow.ai',
    siteName: 'CAFlow AI',
    title: 'CAFlow AI - Compliance Automation for CAs',
    description: 'Automate 60% of your compliance work with AI',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'CAFlow AI - Compliance Automation for CAs',
    description: 'Automate 60% of your compliance work with AI',
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans antialiased`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
