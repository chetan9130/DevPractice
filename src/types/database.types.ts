export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type ProblemCategoryDb = 'web-development' | 'full-stack' | 'ai' | 'machine-learning';

/**
 * Database domain types (replace via `npx supabase gen types typescript --project-id <ref> > src/types/database.types.ts`).
 */
export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          name: string;
          role: 'student' | 'learner' | 'instructor' | 'org_admin' | 'platform_admin';
          goal: string | null;
          experience_level: string | null;
          preferred_language: string | null;
          token_balance: number;
          onboarded: boolean;
          created_at: string;
        };
        Insert: {
          id: string;
          email: string;
          name: string;
          role?: 'student' | 'learner' | 'instructor' | 'org_admin' | 'platform_admin';
          goal?: string | null;
          experience_level?: string | null;
          preferred_language?: string | null;
          token_balance?: number;
          onboarded?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          name?: string;
          role?: 'student' | 'learner' | 'instructor' | 'org_admin' | 'platform_admin';
          goal?: string | null;
          experience_level?: string | null;
          preferred_language?: string | null;
          token_balance?: number;
          onboarded?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      problems: {
        Row: {
          id: string;
          slug: string;
          title: string;
          description: string;
          instructions: string;
          language: string;
          difficulty: 'Easy' | 'Medium' | 'Hard';
          category: ProblemCategoryDb;
          mode: 'debugging' | 'rescue' | 'feature' | 'interview';
          tags: string[];
          initial_files: Json;
          sample_tests: Json;
          hidden_tests: Json;
          ai_enabled: boolean;
          is_published: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slug: string;
          title: string;
          description: string;
          instructions?: string;
          language: string;
          difficulty: 'Easy' | 'Medium' | 'Hard';
          category?: ProblemCategoryDb;
          mode: 'debugging' | 'rescue' | 'feature' | 'interview';
          tags?: string[];
          initial_files?: Json;
          sample_tests?: Json;
          hidden_tests?: Json;
          ai_enabled?: boolean;
          is_published?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          slug?: string;
          title?: string;
          description?: string;
          instructions?: string;
          language?: string;
          difficulty?: 'Easy' | 'Medium' | 'Hard';
          category?: ProblemCategoryDb;
          mode?: 'debugging' | 'rescue' | 'feature' | 'interview';
          tags?: string[];
          initial_files?: Json;
          sample_tests?: Json;
          hidden_tests?: Json;
          ai_enabled?: boolean;
          is_published?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      submissions: {
        Row: {
          id: string;
          user_id: string;
          problem_id: string;
          language: string;
          files: Json;
          status: 'pending' | 'passed' | 'failed' | 'error';
          score: number;
          execution_time_ms: number | null;
          test_results: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          problem_id: string;
          language: string;
          files: Json;
          status: 'pending' | 'passed' | 'failed' | 'error';
          score?: number;
          execution_time_ms?: number | null;
          test_results?: Json | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          problem_id?: string;
          language?: string;
          files?: Json;
          status?: 'pending' | 'passed' | 'failed' | 'error';
          score?: number;
          execution_time_ms?: number | null;
          test_results?: Json | null;
          created_at?: string;
        };
        Relationships: [];
      };
      user_progress: {
        Row: {
          user_id: string;
          problem_id: string;
          status: 'solved' | 'attempted' | 'unsolved';
          updated_at: string;
        };
        Insert: {
          user_id: string;
          problem_id: string;
          status?: 'solved' | 'attempted' | 'unsolved';
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          problem_id?: string;
          status?: 'solved' | 'attempted' | 'unsolved';
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      public_problems: {
        Row: {
          id: string;
          slug: string;
          title: string;
          description: string;
          instructions: string;
          language: string;
          difficulty: 'Easy' | 'Medium' | 'Hard';
          category: ProblemCategoryDb;
          mode: 'debugging' | 'rescue' | 'feature' | 'interview';
          tags: string[];
          initial_files: Json;
          sample_tests: Json;
          ai_enabled: boolean;
          is_published: boolean;
          created_at: string;
          updated_at: string;
        };
        Relationships: [];
      };
    };
    Functions: Record<string, never>;
    Enums: {
      problem_category: ProblemCategoryDb;
    };
    CompositeTypes: Record<string, never>;
  };
}
