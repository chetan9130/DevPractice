'use client';

import { useState } from 'react';
import { ExecutionResult, SupportedLanguage, TestCase } from '@/types/ide';

export function useRunCode() {
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<ExecutionResult | null>(null);

  const runCode = async (params: {
    language: SupportedLanguage;
    code: string;
    files?: Array<{ name: string; content: string }>;
    testCases?: TestCase[];
  }) => {
    setIsRunning(true);
    try {
      const response = await fetch('/api/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data: ExecutionResult = await response.json();
      setResult(data);
      return data;
    } finally {
      setIsRunning(false);
    }
  };

  return { runCode, isRunning, result };
}
