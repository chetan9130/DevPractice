import React from 'react';
import ProtectedRoute from '@/features/auth/components/ProtectedRoute';

export default function AppShellLayout({ children }: { children: React.ReactNode }) {
  return <ProtectedRoute requireOnboarded={false}>{children}</ProtectedRoute>;
}
