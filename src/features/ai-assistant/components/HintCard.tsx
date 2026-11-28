'use client';

import React from 'react';
import { Lightbulb } from 'lucide-react';

interface HintCardProps {
  hint: string;
  policyMode: string;
}

export function HintCard({ hint, policyMode }: HintCardProps) {
  return (
    <div className="p-3 rounded-xl bg-[#F8F6FC] dark:bg-[#15122E] border border-[#E4E0EC] dark:border-[#25204B] text-xs space-y-1">
      <div className="flex items-center gap-1.5 font-semibold text-[#7038F0] dark:text-[#A69BFF]">
        <Lightbulb className="w-3.5 h-3.5" />
        <span>Hint ({policyMode})</span>
      </div>
      <p className="text-[#353148] dark:text-slate-200 leading-relaxed">{hint}</p>
    </div>
  );
}
