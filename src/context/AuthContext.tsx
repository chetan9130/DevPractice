'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { useSession, signIn, signOut } from 'next-auth/react';
import {
  User,
  Session,
  AuthContextType,
  GoalType,
  ExperienceLevel,
  PreferredLanguage,
} from '@/types/auth';
import { saveActiveSession, clearActiveSession, generateToken } from '@/lib/session';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const { data: nextAuthSession, status: nextAuthStatus } = useSession();

  // Hydrate authenticated user directly from Supabase via /api/user/profile
  useEffect(() => {
    let cancelled = false;

    if (nextAuthStatus === 'loading') {
      return;
    }

    if (nextAuthStatus === 'authenticated' && nextAuthSession?.user?.email) {
      const email = nextAuthSession.user.email.toLowerCase();

      fetch('/api/user/profile')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (cancelled) return;
          const p = data?.profile;
          const hydratedUser: User = {
            id: p?.id || (nextAuthSession.user as { id?: string }).id || `usr_${Date.now()}`,
            name: p?.name || nextAuthSession.user?.name || email.split('@')[0],
            email,
            avatar: p?.avatar_url || nextAuthSession.user?.image || undefined,
            role: p?.role || 'learner',
            provider: p?.provider || 'email',
            onboarded: Boolean(p?.onboarded),
            goal: p?.goal || undefined,
            experienceLevel: p?.experience_level || undefined,
            preferredLanguage: p?.preferred_language || undefined,
            createdAt: p?.created_at || new Date().toISOString(),
            tokenBalance: typeof p?.token_balance === 'number' ? p.token_balance : 15000,
          };

          const active: Session = {
            token: generateToken(hydratedUser.id),
            user: hydratedUser,
            expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
          };

          saveActiveSession(active);
          setUser(hydratedUser);
          setSession(active);
          setIsLoading(false);
        })
        .catch(() => {
          if (cancelled) return;
          const fallbackUser: User = {
            id: (nextAuthSession.user as { id?: string }).id || `usr_${Date.now()}`,
            name: nextAuthSession.user?.name || email.split('@')[0],
            email,
            avatar: nextAuthSession.user?.image || undefined,
            role: 'learner',
            provider: 'email',
            onboarded: false,
            createdAt: new Date().toISOString(),
            tokenBalance: 15000,
          };
          const active: Session = {
            token: generateToken(fallbackUser.id),
            user: fallbackUser,
            expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
          };
          saveActiveSession(active);
          setUser(fallbackUser);
          setSession(active);
          setIsLoading(false);
        });
    } else {
      clearActiveSession();
      setUser(null);
      setSession(null);
      setIsLoading(false);
    }

    return () => {
      cancelled = true;
    };
  }, [nextAuthSession, nextAuthStatus]);

  const login = async (
    email: string,
    password?: string
  ): Promise<{ success: boolean; error?: string }> => {
    setIsLoading(true);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setIsLoading(false);
      return { success: false, error: 'Please enter a valid email address.' };
    }

    const result = await signIn('credentials', {
      redirect: false,
      email: cleanEmail,
      password: password || '',
      mode: 'login',
    });

    if (!result || result.error) {
      setIsLoading(false);
      return {
        success: false,
        error: result?.error || 'Invalid email or password.',
      };
    }

    setIsLoading(false);
    return { success: true };
  };

  const signup = async (
    name: string,
    email: string,
    password?: string
  ): Promise<{ success: boolean; error?: string }> => {
    setIsLoading(true);

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName) {
      setIsLoading(false);
      return { success: false, error: 'Name is required.' };
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setIsLoading(false);
      return { success: false, error: 'Please provide a valid email address.' };
    }
    if (!password || password.length < 6) {
      setIsLoading(false);
      return { success: false, error: 'Password must be at least 6 characters long.' };
    }

    const result = await signIn('credentials', {
      redirect: false,
      name: cleanName,
      email: cleanEmail,
      password,
      mode: 'signup',
    });

    if (!result || result.error) {
      setIsLoading(false);
      return {
        success: false,
        error: result?.error || 'Could not create account.',
      };
    }

    setIsLoading(false);
    return { success: true };
  };

  const loginWithOAuth = async (
    provider: 'google' | 'github' | 'microsoft'
  ): Promise<{ success: boolean; error?: string }> => {
    const nextAuthProvider = provider === 'microsoft' ? 'azure-ad' : provider;
    await signIn(nextAuthProvider, { callbackUrl: '/dashboard' });
    return { success: true };
  };

  const setUserGoal = async (
    goal: GoalType,
    experienceLevel: ExperienceLevel,
    preferredLanguage: PreferredLanguage
  ): Promise<{ success: boolean; error?: string }> => {
    if (!user || !session) {
      return { success: false, error: 'User is not authenticated.' };
    }

    const res = await fetch('/api/user/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        goal,
        experienceLevel,
        preferredLanguage,
        onboarded: true,
      }),
    });

    if (!res.ok) {
      return { success: false, error: 'Failed to save your preferences to the database.' };
    }

    const updatedUser: User = {
      ...user,
      goal,
      experienceLevel,
      preferredLanguage,
      onboarded: true,
    };

    const updatedSession: Session = {
      ...session,
      user: updatedUser,
    };
    saveActiveSession(updatedSession);
    setUser(updatedUser);
    setSession(updatedSession);
    return { success: true };
  };

  const logout = () => {
    clearActiveSession();
    setUser(null);
    setSession(null);
    try {
      signOut({ redirect: false });
    } catch {
      // ignore
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        isLoading,
        isAuthenticated: !!user,
        isOnboarded: !!user?.onboarded,
        login,
        signup,
        loginWithOAuth,
        setUserGoal,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
