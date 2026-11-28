import { NextAuthOptions } from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
import GithubProvider from 'next-auth/providers/github';
import AzureADProvider from 'next-auth/providers/azure-ad';
import CredentialsProvider from 'next-auth/providers/credentials';
import crypto from 'crypto';
import { getSupabaseAdmin } from '@/lib/supabase/server';

if (!process.env.NEXTAUTH_SECRET) {
  throw new Error(
    'NEXTAUTH_SECRET environment variable is required. ' +
      'Generate one with: openssl rand -base64 32'
  );
}

interface StoredAccount {
  id: string;
  name: string;
  email: string;
  salt: string;
  passwordHash: string;
  provider: string;
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

async function findAccountByEmail(email: string): Promise<StoredAccount | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    throw new Error('Database is not configured. Check NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('id, name, email, password_salt, password_hash, provider')
    .eq('email', email)
    .maybeSingle();

  if (error) {
    throw new Error('Unable to query user profile. Ensure supabase/schema.sql has been synced.');
  }

  if (!data || !data.password_salt || !data.password_hash) {
    return null;
  }

  return {
    id: data.id,
    name: data.name,
    email: data.email,
    salt: data.password_salt,
    passwordHash: data.password_hash,
    provider: data.provider || 'email',
  };
}

async function createAccount(account: StoredAccount): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    throw new Error('Database is not configured.');
  }

  const { error } = await supabase.from('profiles').insert({
    id: account.id,
    email: account.email,
    name: account.name,
    provider: account.provider,
    password_salt: account.salt,
    password_hash: account.passwordHash,
    onboarded: false,
    token_balance: 15000,
  });

  if (error) {
    throw new Error('Could not create account. Please try again.');
  }
}

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID || '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
      authorization: {
        params: {
          prompt: 'consent',
          access_type: 'offline',
          response_type: 'code',
        },
      },
    }),

    GithubProvider({
      clientId: process.env.GITHUB_ID || '',
      clientSecret: process.env.GITHUB_SECRET || '',
    }),

    AzureADProvider({
      clientId: process.env.AZURE_AD_CLIENT_ID || '',
      clientSecret: process.env.AZURE_AD_CLIENT_SECRET || '',
      tenantId: process.env.AZURE_AD_TENANT_ID || 'common',
    }),

    CredentialsProvider({
      name: 'Email and Password',
      credentials: {
        email: { label: 'Email', type: 'email', placeholder: 'student@college.edu' },
        password: { label: 'Password', type: 'password' },
        name: { label: 'Name', type: 'text' },
        mode: { label: 'Mode', type: 'text' }, // 'login' | 'signup'
      },
      async authorize(credentials) {
        if (!credentials?.email) {
          throw new Error('Email is required.');
        }

        const email = credentials.email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          throw new Error('Please enter a valid email address.');
        }

        if (!credentials.password || credentials.password.length < 6) {
          throw new Error('Password must be at least 6 characters long.');
        }

        const mode = credentials.mode || 'login';

        if (mode === 'signup') {
          const existing = await findAccountByEmail(email);
          if (existing) {
            throw new Error('An account with this email already exists. Please log in.');
          }
          const displayName = (credentials.name || email.split('@')[0]).trim().slice(0, 80);
          const salt = crypto.randomBytes(16).toString('hex');
          const account: StoredAccount = {
            id: `usr_${crypto.randomBytes(8).toString('hex')}`,
            name: displayName,
            email,
            salt,
            passwordHash: hashPassword(credentials.password, salt),
            provider: 'email',
          };
          await createAccount(account);
          return {
            id: account.id,
            name: account.name,
            email: account.email,
          };
        }

        const account = await findAccountByEmail(email);
        if (!account || !verifyPassword(credentials.password, account.salt, account.passwordHash)) {
          throw new Error('Invalid email or password.');
        }

        return {
          id: account.id,
          name: account.name,
          email: account.email,
        };
      },
    }),
  ],

  session: {
    strategy: 'jwt',
    maxAge: 7 * 24 * 60 * 60, // 7 days
  },

  pages: {
    signIn: '/login',
    error: '/login',
  },

  callbacks: {
    async signIn({ user, account }) {
      if (account && account.provider !== 'credentials' && user.email) {
        const supabase = getSupabaseAdmin();
        if (supabase) {
          const email = user.email.toLowerCase();
          await supabase.from('profiles').upsert(
            {
              id: user.id || `usr_${crypto.randomBytes(8).toString('hex')}`,
              email,
              name: user.name || email.split('@')[0],
              avatar_url: user.image || null,
              provider: account.provider,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'email', ignoreDuplicates: false }
          );
        }
      }
      return true;
    },
    async jwt({ token, user, account }) {
      if (user) {
        token.id = user.id;
        token.provider = account?.provider;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as { id?: string; provider?: string }).id =
          (token.id as string) || token.sub;
        (session.user as { id?: string; provider?: string }).provider =
          token.provider as string | undefined;
      }
      return session;
    },
  },

  secret: process.env.NEXTAUTH_SECRET,
};
