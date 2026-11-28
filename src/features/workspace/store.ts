import { ExecutionResult, IDEFile } from '@/types/ide';

export interface WorkspaceState {
  activeChallengeId: string;
  files: IDEFile[];
  activeFileId: string;
  executionResult: ExecutionResult | null;
  isRunning: boolean;
}

export const initialWorkspaceState: WorkspaceState = {
  activeChallengeId: 'jwt-auth-challenge',
  files: [],
  activeFileId: '',
  executionResult: null,
  isRunning: false,
};
