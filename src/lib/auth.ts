import { NextAuthOptions } from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
import GithubProvider from 'next-auth/providers/github';
import AzureADProvider from 'next-auth/providers/azure-ad';
import CredentialsProvider from 'next-auth/providers/credentials';

// ✅ SECURITY FIX [CRITICAL-01]: Fail fast if NEXTAUTH_SECRET is not set
if (!process.env.NEXTAUTH_SECRET) {
  throw new Error(
    'NEXTAUTH_SECRET environment variable is required. ' +
    'Generate one with: openssl rand -base64 32'
  );
}

// ✅ SECURITY FIX [CRITICAL-02]: Simple in-memory password store for demo
// In production, replace with a proper database + bcrypt hashing
const DEMO_USERS: Record<string, { passwordHash: string; name: string }> = {
  'alex@devpractice.io': { passwordHash: 'DemoPass123!', name: 'Alex Rivera' },
};

/**
 * Constant-time string comparison to prevent timing attacks.
 */
function safeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

export const authOptions: NextAuthOptions = {
  providers: [
    // 1. Google OAuth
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

    // 2. GitHub OAuth
    GithubProvider({
      clientId: process.env.GITHUB_ID || '',
      clientSecret: process.env.GITHUB_SECRET || '',
    }),

    // 3. Microsoft Azure AD / Entra ID OAuth
    AzureADProvider({
      clientId: process.env.AZURE_AD_CLIENT_ID || '',
      clientSecret: process.env.AZURE_AD_CLIENT_SECRET || '',
      tenantId: process.env.AZURE_AD_TENANT_ID || 'common',
    }),

    // 4. Email & Password Credentials
    CredentialsProvider({
      name: 'Email and Password',
      credentials: {
        email: { label: 'Email', type: 'email', placeholder: 'student@college.edu' },
        password: { label: 'Password', type: 'password' },
      },
      // ✅ SECURITY FIX [CRITICAL-02]: Actually verify password
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error('Email and password are required.');
        }

        const email = credentials.email.trim().toLowerCase();
        const demoUser = DEMO_USERS[email];

        if (!demoUser || !safeCompare(credentials.password, demoUser.passwordHash)) {
          throw new Error('Invalid email or password.');
        }

        return {
          id: `usr_${email.replace(/[^a-z0-9]/g, '_')}`,
          name: demoUser.name,
          email,
          image: `https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80`,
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
    async jwt({ token, user, account }) {
      if (user) {
        token.id = user.id;
        token.provider = account?.provider;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = token.id || token.sub;
        (session.user as any).provider = token.provider;
      }
      return session;
    },
  },

  // ✅ SECURITY FIX [CRITICAL-01]: No hardcoded fallback — uses validated env var
  secret: process.env.NEXTAUTH_SECRET,
};
