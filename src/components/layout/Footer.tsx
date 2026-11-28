'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Code2 } from 'lucide-react';

export default function Footer() {
  const pathname = usePathname();

  if (pathname?.startsWith('/dashboard')) {
    return null;
  }

  return (
    <footer className="border-t border-slate-200 dark:border-white/10 bg-transparent py-10 transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-white dark:bg-[#13151C] border border-slate-200 dark:border-white/10 flex items-center justify-center text-[#5B46F6] dark:text-[#9D8DF8]">
              <Code2 className="w-4 h-4" />
            </div>
            <div>
              <span className="font-semibold text-slate-900 dark:text-white text-sm">DevPractice</span>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real-project debugging & policy-controlled AI assessments
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-slate-500 dark:text-slate-400">
            <Link href="/#practice-modes" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Practice modes
            </Link>
            <Link href="/#ai-assistant" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              AI policy
            </Link>
            <Link href="/login" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Sign in
            </Link>
            <Link href="/signup" className="hover:text-slate-900 dark:hover:text-white transition-colors">
              Create account
            </Link>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span>© {new Date().getFullYear()} DevPractice</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
