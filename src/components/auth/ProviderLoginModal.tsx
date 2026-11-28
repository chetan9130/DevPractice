'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { getStoredUsers, saveStoredUsers, generateToken, saveActiveSession } from '@/lib/session';
import { Session } from '@/types/auth';
import { X, Loader2, Check, AlertCircle } from 'lucide-react';

interface ProviderLoginModalProps {
  provider: 'google' | 'github' | 'microsoft' | null;
  onClose: () => void;
  redirectUrl: string;
}

export default function ProviderLoginModal({
  provider,
  onClose,
  redirectUrl,
}: ProviderLoginModalProps) {
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!provider) return null;

  const safeRedirect =
    redirectUrl.startsWith('/') && !redirectUrl.startsWith('//') ? redirectUrl : '/dashboard';

  const defaultEmail =
    provider === 'google'
      ? 'student.developer@gmail.com'
      : provider === 'github'
      ? 'student-coder@github.com'
      : 'student@university.edu';

  const defaultName =
    provider === 'google'
      ? 'Alex Rivera (Google)'
      : provider === 'github'
      ? 'Alex Rivera (GitHub)'
      : 'Alex Rivera (Microsoft 365)';

  const handleSimulatedOAuthLogin = async (customEmail?: string, customName?: string) => {
    setError(null);
    setLoading(true);

    const finalEmail = (customEmail || email || defaultEmail).trim().toLowerCase();
    const finalName = (customName || name || defaultName).trim();

    try {
      const result = await signIn('credentials', {
        redirect: false,
        email: finalEmail,
        name: finalName,
        mode: 'demo-oauth',
        provider,
      });

      if (!result || result.error) {
        setError(result?.error || 'Sign-in failed. Please try again.');
        setLoading(false);
        return;
      }

      const users = getStoredUsers();
      let existingUser = users.find((u) => u.email.toLowerCase() === finalEmail);

      if (!existingUser) {
        existingUser = {
          id: `usr_${provider}_${Date.now()}`,
          name: finalName,
          email: finalEmail,
          avatar:
            provider === 'google'
              ? 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80'
              : provider === 'github'
              ? 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=150&auto=format&fit=crop&q=80'
              : 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80',
          role: 'learner',
          provider,
          onboarded: false,
          createdAt: new Date().toISOString(),
          tokenBalance: 15000,
        };
        users.push(existingUser);
        saveStoredUsers(users);
      }

      const newSession: Session = {
        token: generateToken(existingUser.id),
        user: existingUser,
        expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
      };

      saveActiveSession(newSession);
      setLoading(false);
      onClose();
      router.push(existingUser.onboarded ? safeRedirect : '/onboarding');
    } catch {
      setError('Unable to complete sign-in. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-[#13151C] rounded-2xl max-w-md w-full border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden relative text-left">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 transition-colors z-10"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-7">
          <div className="mb-4">
            <span className="inline-block text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 mb-2">
              Local Demo OAuth
            </span>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
              {provider === 'google'
                ? 'Continue with Google'
                : provider === 'github'
                ? 'Continue with GitHub'
                : 'Continue with Microsoft'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              OAuth keys are not configured in `.env`. Use a demo account to start a verified local session.
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={() => handleSimulatedOAuthLogin(defaultEmail, defaultName)}
            className="w-full mb-4 p-3 rounded-xl bg-slate-50 dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 transition-colors flex items-center justify-between text-left"
          >
            <div>
              <p className="text-xs font-semibold text-slate-900 dark:text-white">{defaultName}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{defaultEmail}</p>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5B46F6] dark:text-[#9D8DF8]">
              <Check className="w-3.5 h-3.5" />
              One-click
            </span>
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSimulatedOAuthLogin(email, name);
            }}
            className="space-y-3"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Display name (optional)
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Rivera"
                className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:border-[#5B46F6] focus:ring-1 focus:ring-[#5B46F6] outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Email address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={defaultEmail}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:border-[#5B46F6] focus:ring-1 focus:ring-[#5B46F6] outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-[#5B46F6] hover:bg-[#4C38E0] text-white font-medium text-xs flex items-center justify-center gap-2 transition-colors active:scale-[0.99] disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Continue to workspace'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
