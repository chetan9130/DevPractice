import { TestResult } from '@/types/ide';

export function calculateScore(testResults: TestResult[]): number {
  if (testResults.length === 0) return 0;
  const passed = testResults.filter((r) => r.status === 'passed').length;
  return Math.round((passed / testResults.length) * 100);
}
