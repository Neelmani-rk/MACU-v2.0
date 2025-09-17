import type {Metadata} from 'next';
import './globals.css';
import { cn } from '@/lib/utils';
import { Toaster } from '@/components/ui/toaster';
import { AppLayout } from '@/components/layout/app-layout';
import { ScheduleProvider } from '@/contexts/schedule-context';
import { ClientErrorBoundary } from '@/components/layout/client-error-boundary';
import React from 'react';

export const metadata: Metadata = {
  title: 'MACU Fleetly',
  description: 'Vehicle management and scheduling for MACU sports teams.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className={cn('font-body antialiased')}>
        <ClientErrorBoundary>
          <ScheduleProvider>
            <AppLayout>
              {children}
            </AppLayout>
          </ScheduleProvider>
          <Toaster />
        </ClientErrorBoundary>
      </body>
    </html>
  );
}
