import Link from 'next/link';
import { Code2, ArrowLeft } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-[calc(100dvh-4rem)] flex items-center justify-center px-4 py-12 text-center">
      <div className="bg-white dark:bg-[#13151C] p-8 rounded-2xl max-w-md w-full border border-slate-200 dark:border-white/10 shadow-sm">
        <div className="w-11 h-11 rounded-xl bg-[#5B46F6]/10 border border-[#5B46F6]/20 flex items-center justify-center text-[#5B46F6] dark:text-[#9D8DF8] mx-auto mb-4">
          <Code2 className="w-5 h-5" />
        </div>
        <p className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">
          404
        </p>
        <h1 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
          Page not found
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mb-6 leading-relaxed">
          The practice challenge or route you requested does not exist or was moved.
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#5B46F6] hover:bg-[#4C38E0] text-white font-medium text-sm transition-colors active:scale-[0.98]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to home</span>
        </Link>
      </div>
    </div>
  );
}
