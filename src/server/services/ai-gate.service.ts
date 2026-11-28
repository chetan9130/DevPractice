import { AIPolicyMode } from '@/types/ide';

/**
 * Enforces AI policy rules (e.g., blocking code generation during strict assessments).
 */
export function isCodePatchAllowed(policyMode: AIPolicyMode): boolean {
  return policyMode !== 'strict';
}
