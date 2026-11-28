'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import {
  PROBLEM_CATEGORIES,
  PROBLEM_CATEGORY_LABELS,
  PROBLEM_DIFFICULTIES,
  ProblemListFilter,
} from '@/lib/validation/problem';
import { ProblemDifficulty, ProblemListItem, ProblemStatus } from '@/types/ide';
import { CheckCircle2, Circle, Clock, Search, AlertCircle, Code2 } from 'lucide-react';

interface ProblemsExplorerProps {
  items: ProblemListItem[];
  total: number;
  filters: ProblemListFilter;
  errorMessage?: string | null;
}

function StatusIcon({ status }: { status: ProblemStatus }) {
  if (status === 'solved') {
    return (
      <span title="Solved" className="inline-flex items-center text-emerald-500">
        <CheckCircle2 className="w-4 h-4" />
      </span>
    );
  }
  if (status === 'attempted') {
    return (
      <span title="Attempted" className="inline-flex items-center text-amber-500">
        <Clock className="w-4 h-4" />
      </span>
    );
  }
  return (
    <span title="Unsolved" className="inline-flex items-center text-[#8E8A9C]/60 dark:text-slate-600">
      <Circle className="w-4 h-4" />
    </span>
  );
}

function DifficultyBadge({ difficulty }: { difficulty: ProblemDifficulty }) {
  const styles =
    difficulty === 'Easy'
      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
      : difficulty === 'Medium'
      ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
      : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20';

  return (
    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${styles}`}>
      {difficulty}
    </span>
  );
}

export default function ProblemsExplorer({
  items,
  total,
  filters,
  errorMessage,
}: ProblemsExplorerProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [searchInput, setSearchInput] = useState(filters.search);

  useEffect(() => {
    setSearchInput(filters.search);
  }, [filters.search]);

  const updateParams = (updates: Partial<ProblemListFilter>) => {
    const next = { ...filters, ...updates };
    const params = new URLSearchParams();
    if (next.category) params.set('category', next.category);
    if (next.difficulty && next.difficulty !== 'all') params.set('difficulty', next.difficulty);
    if (next.language && next.language !== 'all') params.set('language', next.language);
    if (next.search) params.set('search', next.search);
    if (next.page > 1) params.set('page', String(next.page));

    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  };

  // Debounced search
  useEffect(() => {
    if (searchInput === filters.search) return;
    const timer = setTimeout(() => {
      updateParams({ search: searchInput, page: 1 });
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#353148] dark:text-white">Problems</h1>
          <p className="text-sm text-[#8E8A9C] dark:text-slate-400 mt-1">
            Practice real-world debugging challenges organized by domain and difficulty.
          </p>
        </div>
        <div className="text-xs font-semibold text-[#8E8A9C] dark:text-slate-400">
          {total} {total === 1 ? 'problem' : 'problems'} found
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E4E0EC] dark:border-white/10 pb-3">
        {PROBLEM_CATEGORIES.map((cat) => {
          const active = filters.category === cat;
          return (
            <button
              key={cat}
              onClick={() => updateParams({ category: cat, page: 1 })}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-[#7038F0] text-white shadow-sm'
                  : 'bg-white dark:bg-[#121026] text-[#8E8A9C] dark:text-slate-300 border border-[#E4E0EC] dark:border-white/10 hover:text-[#353148] dark:hover:text-white'
              }`}
            >
              {PROBLEM_CATEGORY_LABELS[cat]}
            </button>
          );
        })}
      </div>

      {/* Difficulty Pills & Search */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', ...PROBLEM_DIFFICULTIES] as const).map((diff) => {
            const active = filters.difficulty === diff;
            return (
              <button
                key={diff}
                onClick={() => updateParams({ difficulty: diff, page: 1 })}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer border ${
                  active
                    ? 'bg-[#7038F0]/15 text-[#7038F0] dark:text-[#A78BFA] border-[#7038F0]/40'
                    : 'bg-white dark:bg-[#121026] text-[#8E8A9C] dark:text-slate-400 border-[#E4E0EC] dark:border-white/10 hover:text-[#353148] dark:hover:text-white'
                }`}
              >
                {diff === 'all' ? 'All' : diff}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#8E8A9C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search problems..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-[#121026] border border-[#E4E0EC] dark:border-white/10 text-xs text-[#353148] dark:text-white placeholder-[#8E8A9C] outline-none focus:border-[#7038F0]"
          />
        </div>
      </div>

      {/* Error State */}
      {errorMessage && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-300 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* LeetCode-style Problem Table */}
      <div className="rounded-2xl bg-white dark:bg-[#121026] border border-[#E4E0EC] dark:border-white/10 overflow-hidden shadow-xs">
        {items.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Code2 className="w-8 h-8 mx-auto text-[#8E8A9C]/60" />
            <p className="text-sm font-semibold text-[#353148] dark:text-white">No problems yet</p>
            <p className="text-xs text-[#8E8A9C] dark:text-slate-400">
              No published problems match your current filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8F6FC] dark:bg-white/[0.03] border-b border-[#E4E0EC] dark:border-white/10 text-xs uppercase text-[#8E8A9C] dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-semibold w-16">Status</th>
                  <th className="px-4 py-3 font-semibold">Title</th>
                  <th className="px-4 py-3 font-semibold">Difficulty</th>
                  <th className="px-4 py-3 font-semibold">Language</th>
                  <th className="px-4 py-3 font-semibold">Tags</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E0EC] dark:divide-white/10">
                {items.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => router.push(`/problems/${item.slug}`)}
                    className="hover:bg-[#F8F6FC] dark:hover:bg-white/[0.04] cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3.5">
                      <StatusIcon status={item.status} />
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-[#353148] dark:text-white">
                      {item.title}
                    </td>
                    <td className="px-4 py-3.5">
                      <DifficultyBadge difficulty={item.difficulty} />
                    </td>
                    <td className="px-4 py-3.5 text-xs font-mono uppercase text-[#7038F0] dark:text-[#A78BFA]">
                      {item.language}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1.5">
                        {item.tags.slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 rounded-md text-[11px] bg-[#F8F6FC] dark:bg-white/5 text-[#8E8A9C] dark:text-slate-300 border border-[#E4E0EC] dark:border-white/10"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
