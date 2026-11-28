'use client';

import React from 'react';
import { Sparkles } from 'lucide-react';

interface AiToggleProps {
  enabled: boolean;
  onToggle: () => void;
}

export function AiToggle({ enabled, onToggle }: AiToggleProps) {
  return (
    <button
      onClick={onToggle}
      className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
        enabled
          ? 'bg-[#7038F0]/15 text-[#7038F0] dark:text-[#A69BFF] border border-[#7038F0]/30'
          : 'text-[#8E8A9C] hover:text-[#353148] dark:text-slate-300'
      }`}
    >
      <Sparkles className="w-3.5 h-3.5" />
      <span>AI Assistant</span>
    </button>
  );
}
