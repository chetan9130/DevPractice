'use client';

import React, { useState } from 'react';
import { Send } from 'lucide-react';

interface LogicInputProps {
  onSubmit: (text: string) => void;
  placeholder?: string;
}

export function LogicInput({ onSubmit, placeholder = 'Describe your debugging logic...' }: LogicInputProps) {
  const [value, setValue] = useState('');

  const handleSend = () => {
    if (!value.trim()) return;
    onSubmit(value.trim());
    setValue('');
  };

  return (
    <div className="flex items-center gap-2 bg-white dark:bg-[#14102E] border border-[#E4E0EC] dark:border-[#292254] rounded-xl px-3 py-1.5">
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && handleSend()}
        placeholder={placeholder}
        className="flex-1 bg-transparent outline-none text-xs text-[#353148] dark:text-white"
      />
      <button
        onClick={handleSend}
        className="w-7 h-7 rounded-lg bg-[#7038F0] text-white flex items-center justify-center"
      >
        <Send className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
