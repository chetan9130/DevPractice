'use client';

import { useState } from 'react';
import { SupportedLanguage, TestCase } from '@/types/ide';

export function useSubmission() {
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submitSolution = async (params: {
    problemId: string;
    language: SupportedLanguage;
    code: string;
    files?: Array<{ name: string; content: string }>;
    testCases: TestCase[];
  }) => {
    setIsSubmitting(true);
    try {
      const response = await fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      return await response.json();
    } finally {
      setIsSubmitting(false);
    }
  };

  return { submitSolution, isSubmitting };
}
