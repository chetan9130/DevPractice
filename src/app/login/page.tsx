'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import SocialButtons from '@/components/auth/SocialButtons';
import { Code2, Mail, Lock, Eye, EyeOff, AlertCircle, Loader2, Sparkles, ArrowRight } from 'lucide-react';

function LoginForm() {
  const { login, isAuthenticated, isOnboarded } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  // ✅ SECURITY FIX [HIGH-02]: Validate redirect to prevent open redirect attacks
  const rawRedirect = searchParams.get('redirect') || '/dashboard';
  const redirect = (rawRedirect.startsWith('/') && !rawRedirect.startsWith('//'))
    ? rawRedirect
    : '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // If already logged in, redirect
  React.useEffect(() => {
    if (isAuthenticated) {
      if (!isOnboarded) {
        router.push('/onboarding');
      } else {
        router.push(redirect);
      }
    }
  }, [isAuthenticated, isOnboarded, redirect, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await login(email, password);
      if (!res.success) {
        setError(res.error || 'Failed to sign in. Please check your credentials.');
      } else {
        router.push(redirect);
      }
    } catch (err: any) {
      setError(err?.message || 'An unexpected error occurred.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto">
      {/* Auth Card */}
      <div className="rounded-2xl p-8 relative overflow-hidden bg-white dark:bg-[#13151C] border border-slate-200 dark:border-white/10 shadow-sm transition-colors duration-200">

        {/* Card Header */}
        <div className="text-center mb-7">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-[#7038F0]/10 dark:bg-[#8C60F3]/15 border border-[#7038F0]/20 dark:border-[#8C60F3]/30 mb-3 text-[#7038F0] dark:text-[#A78BFA] shadow-xs">
            <Code2 className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#353148] dark:text-white">Welcome Back</h1>
          <p className="text-xs text-[#8E8A9C] dark:text-slate-400 mt-1.5">
            Log in to continue debugging real projects & practicing with AI
          </p>
        </div>

        {/* OAuth Buttons */}
        <SocialButtons />

        {/* Divider */}
        <div className="relative my-6 flex items-center justify-center">
          <div className="w-full border-t border-[#E4E0EC] dark:border-white/10" />
          <span className="bg-white dark:bg-[#13151C] px-3 text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider absolute">
            Or sign in with email
          </span>
        </div>

        {/* Error / Info Alerts */}
        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{error}</span>
          </div>
        )}
        {info && (
          <div className="mb-4 p-3 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 text-xs">
            {info}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#353148] dark:text-slate-200 mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#8E8A9C] dark:text-slate-500">
                <Mail className="w-4 h-4" />
              </div>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@college.edu or company.com"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F8F6FC] dark:bg-[#1B1939]/80 border border-[#E4E0EC] dark:border-white/10 focus:border-[#7038F0] dark:focus:border-[#8C60F3] focus:ring-1 focus:ring-[#7038F0] dark:focus:ring-[#8C60F3] text-sm text-[#353148] dark:text-white placeholder-[#8E8A9C] dark:placeholder-slate-500 transition-all outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-[#353148] dark:text-slate-200">Password</label>
              <button
                type="button"
                onClick={() =>
                  setInfo(
                    'Password reset emails are disabled in local mode. Use the demo learner account or create a new account.'
                  )
                }
                className="text-[11px] text-[#5B46F6] dark:text-[#9D8DF8] hover:underline font-medium transition-colors"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#8E8A9C] dark:text-slate-500">
                <Lock className="w-4 h-4" />
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#F8F6FC] dark:bg-[#1B1939]/80 border border-[#E4E0EC] dark:border-white/10 focus:border-[#7038F0] dark:focus:border-[#8C60F3] focus:ring-1 focus:ring-[#7038F0] dark:focus:ring-[#8C60F3] text-sm text-[#353148] dark:text-white placeholder-[#8E8A9C] dark:placeholder-slate-500 transition-all outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#8E8A9C] hover:text-[#353148] dark:hover:text-white"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center">
            <input
              id="remember-me"
              type="checkbox"
              defaultChecked
              className="h-4 w-4 rounded border-[#E4E0EC] dark:border-white/20 bg-white dark:bg-[#1B1939] text-[#7038F0] dark:text-[#8C60F3] focus:ring-[#7038F0] dark:focus:ring-[#8C60F3] focus:ring-offset-0"
            />
            <label htmlFor="remember-me" className="ml-2 block text-xs text-[#8E8A9C] dark:text-slate-400 cursor-pointer">
              Remember my session on this device
            </label>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-xl bg-[#7038F0] hover:bg-[#5E26E5] dark:bg-[#8C60F3] dark:hover:bg-[#7A4AEB] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-md shadow-[#7038F0]/20 dark:shadow-lg dark:shadow-[#8C60F3]/30 transition-all duration-200 active:scale-[0.99] disabled:opacity-50 mt-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Signing in...</span>
              </>
            ) : (
              <>
                <span>Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Footer Link */}
        <div className="text-center mt-6 text-xs text-[#8E8A9C] dark:text-slate-400">
          Don&apos;t have an account?{' '}
          <Link
            href="/signup"
            className="font-semibold text-[#7038F0] dark:text-[#A78BFA] hover:text-[#5E26E5] dark:hover:text-[#C4B5FD] transition-colors"
          >
            Create an account
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-[calc(100dvh-4rem)] flex items-center justify-center px-4 py-12 relative bg-[#FAF9F7] dark:bg-[#0C0D12] transition-colors duration-200">
      <Suspense
        fallback={
          <div className="flex items-center justify-center text-[#8E8A9C] text-sm">
            <Loader2 className="w-5 h-5 animate-spin mr-2 text-[#8C60F3]" /> Loading...
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </div>
  );
}
