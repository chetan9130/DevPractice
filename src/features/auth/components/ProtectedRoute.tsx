'use client';

import React, { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Loader2 } from 'lucide-react';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requireOnboarded?: boolean;
}

export default function ProtectedRoute({
  children,
  requireOnboarded = true,
}: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, isOnboarded } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isLoading) {
      if (!isAuthenticated) {
        router.push(`/login?redirect=${encodeURIComponent(pathname)}`);
      } else if (requireOnboarded && !isOnboarded && pathname !== '/onboarding') {
        router.push('/onboarding');
      }
    }
  }, [isLoading, isAuthenticated, isOnboarded, requireOnboarded, pathname, router]);

  if (isLoading) {
    return (
      <div className="min-h-dvh bg-[#FAF9F7] dark:bg-[#0C0D12] flex flex-col items-center justify-center text-slate-900 dark:text-slate-100">
        <div className="w-11 h-11 rounded-xl bg-white dark:bg-[#13151C] border border-slate-200 dark:border-white/10 flex items-center justify-center text-[#5B46F6] dark:text-[#9D8DF8] mb-3 shadow-xs">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
          Verifying session...
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  if (requireOnboarded && !isOnboarded && pathname !== '/onboarding') {
    return null;
  }

  return <>{children}</>;
}
