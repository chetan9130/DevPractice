'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import ProtectedRoute from '@/features/auth/components/ProtectedRoute';
import { GoalType, ExperienceLevel, PreferredLanguage } from '@/types/auth';
import {
  Bug,
  Code2,
  Clock,
  CheckCircle2,
  ArrowRight,
  AlertCircle,
  Loader2,
} from 'lucide-react';

interface GoalOption {
  id: GoalType;
  title: string;
  tag: string;
  icon: React.ElementType;
  description: string;
  skills: string[];
  sampleChallenge: string;
}

const GOAL_OPTIONS: GoalOption[] = [
  {
    id: 'debugging',
    title: 'Debugging round',
    tag: 'Most popular',
    icon: Bug,
    description:
      'Diagnose and repair production bugs in multi-file services: broken auth, HTTP 500s, race conditions, and null references.',
    skills: ['Root-cause analysis', 'Log inspection', 'Regression safety', 'Prompt efficiency'],
    sampleChallenge: 'Fix broken JWT authentication & password verification',
  },
  {
    id: 'fullstack',
    title: 'Feature implementation',
    tag: 'Core engineering',
    icon: Code2,
    description:
      'Extend existing repositories with new endpoints, database queries, and pagination without breaking existing test suites.',
    skills: ['REST endpoints', 'Schema design', 'Acceptance tests', 'Clean architecture'],
    sampleChallenge: 'Implement filtered product pagination in Node.js',
  },
  {
    id: 'interview',
    title: 'Interview simulation',
    tag: 'Timed exam',
    icon: Clock,
    description:
      'Timed technical screening rounds with strict AI policy restrictions, token budgets, and hidden evaluation suites.',
    skills: ['Token budgeting', 'Timed debugging', 'Hidden tests', 'Verification habits'],
    sampleChallenge: '45-min screening: banking transaction double-charge bug',
  },
];

function OnboardingContent() {
  const { user, setUserGoal } = useAuth();
  const router = useRouter();

  const [selectedGoal, setSelectedGoal] = useState<GoalType>('debugging');
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>('intermediate');
  const [preferredLanguage, setPreferredLanguage] = useState<PreferredLanguage>('javascript');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSaveGoal = async () => {
    setError(null);
    setSaving(true);
    try {
      const res = await setUserGoal(selectedGoal, experienceLevel, preferredLanguage);
      if (res.success) {
        router.push('/dashboard');
      } else {
        setError(res.error || 'Could not save your learning goal. Please try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-12">
      <div className="max-w-2xl mb-10">
        <p className="text-xs font-mono font-semibold text-[#5B46F6] dark:text-[#9D8DF8] mb-2">
          Step 1 of 1 — Workspace setup
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white mb-3">
          Choose your primary practice track
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
          Welcome, <span className="font-semibold text-slate-900 dark:text-white">{user?.name}</span>.
          We use this to prioritize your challenge queue, default AI policy tier, and starting language.
        </p>
      </div>

      {error && (
        <div className="mb-6 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-8">
        {GOAL_OPTIONS.map((goal) => {
          const Icon = goal.icon;
          const isSelected = selectedGoal === goal.id;

          return (
            <button
              key={goal.id}
              type="button"
              onClick={() => setSelectedGoal(goal.id)}
              className={`text-left rounded-2xl p-6 transition-all duration-200 border flex flex-col justify-between focus:outline-none focus:ring-2 focus:ring-[#5B46F6] ${
                isSelected
                  ? 'bg-white dark:bg-[#151722] border-[#5B46F6] ring-1 ring-[#5B46F6]/30 shadow-sm'
                  : 'bg-white dark:bg-[#13151C] border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
              }`}
            >
              <div>
                <div className="flex items-start justify-between mb-4">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                      isSelected
                        ? 'bg-[#5B46F6] text-white'
                        : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                      {goal.tag}
                    </span>
                    {isSelected && <CheckCircle2 className="w-4 h-4 text-[#5B46F6] dark:text-[#9D8DF8]" />}
                  </div>
                </div>

                <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-2">
                  {goal.title}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-4">
                  {goal.description}
                </p>

                <div className="flex flex-wrap gap-1.5 mb-5">
                  {goal.skills.map((skill, idx) => (
                    <span
                      key={idx}
                      className="text-[11px] px-2 py-0.5 rounded-md bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-3.5 border-t border-slate-100 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-medium text-slate-700 dark:text-slate-300 block mb-0.5">
                  Starter challenge
                </span>
                <span>{goal.sampleChallenge}</span>
              </div>
            </button>
          );
        })}
      </div>

      <div className="bg-white dark:bg-[#13151C] rounded-2xl p-6 mb-8 border border-slate-200 dark:border-white/10">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
          Experience & language defaults
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
              Experience level
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'beginner', label: 'Beginner', desc: '1st–2nd year' },
                { id: 'intermediate', label: 'Intermediate', desc: 'Placement prep' },
                { id: 'advanced', label: 'Advanced', desc: 'Systems focus' },
              ].map((lvl) => (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => setExperienceLevel(lvl.id as ExperienceLevel)}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    experienceLevel === lvl.id
                      ? 'bg-[#5B46F6]/10 border-[#5B46F6] text-slate-900 dark:text-white'
                      : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-white/20'
                  }`}
                >
                  <p className="text-xs font-semibold leading-tight">{lvl.label}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{lvl.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
              Primary language
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[
                { id: 'javascript', label: 'Node / JS' },
                { id: 'python', label: 'Python' },
                { id: 'java', label: 'Java' },
                { id: 'cpp', label: 'C++' },
              ].map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => setPreferredLanguage(lang.id as PreferredLanguage)}
                  className={`py-2.5 px-2 rounded-xl border text-center transition-colors ${
                    preferredLanguage === lang.id
                      ? 'bg-[#5B46F6]/10 border-[#5B46F6] text-slate-900 dark:text-white font-semibold'
                      : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-white/20'
                  }`}
                >
                  <span className="text-xs">{lang.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white dark:bg-[#13151C] rounded-2xl p-4 border border-slate-200 dark:border-white/10">
        <p className="text-xs text-slate-600 dark:text-slate-400">
          You can update your track and language anytime from the dashboard.
        </p>

        <button
          type="button"
          onClick={handleSaveGoal}
          disabled={saving}
          className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#5B46F6] hover:bg-[#4C38E0] text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.98] disabled:opacity-50"
        >
          {saving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Saving preferences...</span>
            </>
          ) : (
            <>
              <span>Open workspace</span>
              <ArrowRight className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <ProtectedRoute requireOnboarded={false}>
      <OnboardingContent />
    </ProtectedRoute>
  );
}
