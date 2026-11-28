import React from 'react';
import { redirect } from 'next/navigation';
import { requireAdminUser } from '@/server/auth';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const auth = await requireAdminUser();
  if (auth.status === 401) {
    redirect('/login?redirect=/admin/problems');
  }
  if (auth.status === 403) {
    redirect('/dashboard');
  }
  return <>{children}</>;
}
