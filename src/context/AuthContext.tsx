'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { createSupabaseBrowserClient, isSupabaseConfigured } from '@/lib/supabase/client';
import {
  User,
  Profile,
  AuthContextType,
  AuthResult,
  GoalType,
  ExperienceLevel,
  PreferredLanguage,
  UserRole,
} from '@/types/auth';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function mapToAppUser(sbUser: SupabaseUser, profile: Profile | null): User {
  const email = profile?.email || sbUser.email || '';
  const name =
    profile?.name ||
    (sbUser.user_metadata?.name as string | undefined) ||
    (sbUser.user_metadata?.full_name as string | undefined) ||
    email.split('@')[0] ||
    'Student';

  return {
    id: sbUser.id,
    name,
    email,
    avatar: sbUser.user_metadata?.avatar_url as string | undefined,
    role: (profile?.role as UserRole) || 'student',
    provider: (sbUser.app_metadata?.provider as string) || 'email',
    onboarded: Boolean(profile?.onboarded),
    goal: (profile?.goal as GoalType | undefined) ?? undefined,
    experienceLevel: (profile?.experience_level as ExperienceLevel | undefined) ?? undefined,
    preferredLanguage: (profile?.preferred_language as PreferredLanguage | undefined) ?? undefined,
    createdAt: profile?.created_at || sbUser.created_at,
    tokenBalance: profile?.token_balance ?? 15000,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(
    () => (isSupabaseConfigured() ? createSupabaseBrowserClient() : null),
    []
  );

  const [sbUser, setSbUser] = useState<SupabaseUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const loadProfile = useCallback(
    async (authUser: SupabaseUser): Promise<Profile | null> => {
      if (!supabase) return null;
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .maybeSingle();

      if (!error && data) {
        return data as unknown as Profile;
      }

      // Ensure profile row exists if trigger did not run yet
      const email = authUser.email ?? '';
      const name =
        (authUser.user_metadata?.name as string | undefined) ||
        email.split('@')[0] ||
        'Student';

      const { data: inserted } = await supabase
        .from('profiles')
        .upsert(
          {
            id: authUser.id,
            email,
            name,
            role: 'student',
          },
          { onConflict: 'id' }
        )
        .select('*')
        .single();

      return (inserted as unknown as Profile) ?? null;
    },
    [supabase]
  );

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    const init = async () => {
      try {
        const {
          data: { user: currentUser },
        } = await supabase.auth.getUser();
        if (!mounted) return;
        setSbUser(currentUser);
        if (currentUser) {
          const prof = await loadProfile(currentUser);
          if (mounted) setProfile(prof);
        } else {
          setProfile(null);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    init();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!mounted) return;
      const nextUser = session?.user ?? null;
      setSbUser(nextUser);
      if (nextUser) {
        const prof = await loadProfile(nextUser);
        if (mounted) setProfile(prof);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [supabase, loadProfile]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      if (!supabase) {
        return { success: false, error: 'Supabase is not configured.' };
      }
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !password) {
        return { success: false, error: 'Email and password are required.' };
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) {
        return { success: false, error: error.message };
      }

      if (data.user) {
        setSbUser(data.user);
        const prof = await loadProfile(data.user);
        setProfile(prof);
      }

      return { success: true };
    },
    [supabase, loadProfile]
  );

  const signUp = useCallback(
    async (name: string, email: string, password: string): Promise<AuthResult> => {
      if (!supabase) {
        return { success: false, error: 'Supabase is not configured.' };
      }
      const cleanName = name.trim();
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanName) {
        return { success: false, error: 'Name is required.' };
      }
      if (!cleanEmail || !cleanEmail.includes('@')) {
        return { success: false, error: 'Please provide a valid email address.' };
      }

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { name: cleanName },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/`,
        },
      });

      if (error) {
        return { success: false, error: error.message };
      }

      // Require explicit login after signup rather than auto-signing in
      if (data.session) {
        await supabase.auth.signOut();
      }
      setSbUser(null);
      setProfile(null);

      return { success: true };
    },
    [supabase]
  );

  const signInWithOAuth = useCallback(
    async (
      provider: 'google' | 'github' | 'microsoft',
      redirectTo: string = '/'
    ): Promise<AuthResult> => {
      if (!supabase) {
        return { success: false, error: 'Supabase is not configured.' };
      }
      const safeNext =
        redirectTo.startsWith('/') && !redirectTo.startsWith('//') ? redirectTo : '/';
      const sbProvider = provider === 'microsoft' ? 'azure' : provider;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: sbProvider,
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(safeNext)}`,
        },
      });

      if (error) {
        return { success: false, error: error.message };
      }
      return { success: true };
    },
    [supabase]
  );

  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSbUser(null);
    setProfile(null);
  }, [supabase]);

  const setUserGoal = useCallback(
    async (
      goal: GoalType,
      experienceLevel: ExperienceLevel,
      preferredLanguage: PreferredLanguage
    ): Promise<AuthResult> => {
      if (!supabase || !sbUser) {
        return { success: false, error: 'User is not authenticated.' };
      }

      const { data, error } = await supabase
        .from('profiles')
        .update({
          goal,
          experience_level: experienceLevel,
          preferred_language: preferredLanguage,
          onboarded: true,
        })
        .eq('id', sbUser.id)
        .select('*')
        .single();

      if (error) {
        return { success: false, error: error.message };
      }

      setProfile(data as unknown as Profile);
      return { success: true };
    },
    [supabase, sbUser]
  );

  const login = useCallback(
    (email: string, password: string = '') => signIn(email, password),
    [signIn]
  );

  const signup = useCallback(
    (name: string, email: string, password: string = '') => signUp(name, email, password),
    [signUp]
  );

  const user = useMemo(
    () => (sbUser ? mapToAppUser(sbUser, profile) : null),
    [sbUser, profile]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        isLoading: loading,
        isAuthenticated: !!sbUser,
        isOnboarded: !!user?.onboarded,
        signIn,
        signUp,
        signInWithOAuth,
        signOut,
        login,
        signup,
        loginWithOAuth: signInWithOAuth,
        setUserGoal,
        logout: signOut,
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
