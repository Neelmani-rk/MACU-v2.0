import React from 'react';
import { AppHeader } from './header';

export function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen w-full flex-col">
      <AppHeader />
      <main className="flex-grow p-4 sm:p-6 lg:p-8">
        {children}
      </main>
    </div>
  );
}
