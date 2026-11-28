'use client';

import { useEffect } from 'react';
import { IDEFile } from '@/types/ide';
import { ideStorage } from '@/lib/ide/storage';

export function useAutosave(
  challengeId: string,
  files: IDEFile[],
  userId?: string,
  delayMs: number = 1500
) {
  useEffect(() => {
    if (!files.length) return;
    const timer = setTimeout(() => {
      ideStorage.saveChallengeFiles(challengeId, files, userId);
    }, delayMs);
    return () => clearTimeout(timer);
  }, [challengeId, files, userId, delayMs]);
}
