export type UserRole = 'student' | 'learner' | 'instructor' | 'org_admin' | 'platform_admin';

export type GoalType = 'debugging' | 'fullstack' | 'interview';

export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced';

export type PreferredLanguage = 'javascript' | 'python' | 'java' | 'cpp';

export interface Profile {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  goal?: GoalType | null;
  experience_level?: ExperienceLevel | null;
  preferred_language?: PreferredLanguage | null;
  token_balance: number;
  onboarded: boolean;
  created_at: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  role: UserRole;
  provider: string;
  onboarded: boolean;
  goal?: GoalType;
  experienceLevel?: ExperienceLevel;
  preferredLanguage?: PreferredLanguage;
  createdAt: string;
  tokenBalance: number;
}

export interface AuthResult {
  success: boolean;
  error?: string;
}

export interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  isLoading: boolean;
  isAuthenticated: boolean;
  isOnboarded: boolean;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (name: string, email: string, password: string) => Promise<AuthResult>;
  signInWithOAuth: (
    provider: 'google' | 'github' | 'microsoft',
    redirectTo?: string
  ) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  login: (email: string, password?: string) => Promise<AuthResult>;
  signup: (name: string, email: string, password?: string) => Promise<AuthResult>;
  loginWithOAuth: (
    provider: 'google' | 'github' | 'microsoft',
    redirectTo?: string
  ) => Promise<AuthResult>;
  setUserGoal: (
    goal: GoalType,
    experienceLevel: ExperienceLevel,
    preferredLanguage: PreferredLanguage
  ) => Promise<AuthResult>;
  logout: () => Promise<void>;
}
