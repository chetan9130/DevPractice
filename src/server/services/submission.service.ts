import { executeInIsolatedRunner } from '@/server/clients/judge.client';
import { submissionRepository } from '@/server/repositories/submission.repository';
import { calculateScore } from '@/server/services/scoring.service';
import { ExecutionResult, SupportedLanguage, TestCase, TestResult } from '@/types/ide';

export async function runCodeAndTests(params: {
  language: SupportedLanguage;
  code: string;
  files?: Array<{ name: string; content: string }>;
  stdin?: string;
  testCases?: TestCase[];
}): Promise<ExecutionResult> {
  const execResult = await executeInIsolatedRunner(
    params.language,
    params.code,
    params.stdin,
    params.files
  );

  let testResults: TestResult[] | undefined;

  if (params.testCases && params.testCases.length > 0) {
    testResults = [];
    for (const tc of params.testCases) {
      const tcStart = Date.now();
      const tcExec = await executeInIsolatedRunner(
        params.language,
        params.code,
        tc.input,
        params.files
      );
      const duration = Date.now() - tcStart;

      let passed = false;
      if (tcExec.exitCode === 0) {
        const cleanActual = tcExec.stdout.replace(/\r\n/g, '\n').trim();
        const cleanExpected = tc.expectedOutput.replace(/\r\n/g, '\n').trim();
        passed = cleanActual === cleanExpected;
      }

      testResults.push({
        testCaseId: tc.id,
        name: tc.name,
        status: passed ? 'passed' : tcExec.exitCode !== 0 ? 'error' : 'failed',
        actualOutput: tcExec.stdout || (tcExec.stderr ? `Error: ${tcExec.stderr}` : 'No output'),
        expectedOutput: tc.expectedOutput,
        executionTimeMs: duration,
        memoryKb: undefined,
        errorMessage: tcExec.stderr || (passed ? undefined : 'Output did not match expected criteria.'),
      });
    }
  }

  return {
    stdout: execResult.stdout,
    stderr: execResult.stderr,
    exitCode: execResult.exitCode,
    executionTimeMs: execResult.executionTimeMs,
    memoryKb: undefined,
    runtimeError: execResult.stderr && execResult.exitCode !== 0 ? execResult.stderr : undefined,
    testResults,
  };
}

export async function createSubmission(params: {
  userId: string;
  problemId: string;
  language: SupportedLanguage;
  code: string;
  files?: Array<{ name: string; content: string }>;
  testCases: TestCase[];
}) {
  const result = await runCodeAndTests(params);
  const testResults = result.testResults ?? [];
  const score = calculateScore(testResults);
  const allPassed = testResults.length > 0 && testResults.every((r) => r.status === 'passed');

  const record = await submissionRepository.save({
    id: `sub_${Date.now()}`,
    userId: params.userId,
    problemId: params.problemId,
    status: result.exitCode !== 0 ? 'error' : allPassed ? 'passed' : 'failed',
    score,
    testResults,
    createdAt: new Date().toISOString(),
  });

  return { submission: record, execution: result };
}
