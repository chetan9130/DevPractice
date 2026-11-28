import { ProblemInput, ProblemListFilter, ProblemUpdateInput } from '@/lib/validation/problem';
import { AdminProblemRecord, problemRepository } from '@/server/repositories/problem.repository';
import { Challenge, ProblemListItem } from '@/types/ide';

export const problemService = {
  async listProblems(
    filters: ProblemListFilter,
    userId?: string
  ): Promise<{ items: ProblemListItem[]; total: number }> {
    return problemRepository.findPublishedListings(filters, userId);
  },

  async getProblemBySlug(slug: string): Promise<Challenge | null> {
    return problemRepository.findBySlug(slug);
  },

  // --- Admin ---
  async listAdminProblems(): Promise<AdminProblemRecord[]> {
    return problemRepository.findAllAdmin();
  },

  async createAdminProblem(input: ProblemInput): Promise<AdminProblemRecord> {
    return problemRepository.createAdmin(input);
  },

  async updateAdminProblem(id: string, input: ProblemUpdateInput): Promise<AdminProblemRecord> {
    const existing = await problemRepository.findByIdAdmin(id);
    if (!existing) {
      throw new Error('Problem not found.');
    }

    const nextPublished = input.isPublished ?? existing.isPublished;
    const nextFiles = input.initialFiles ?? existing.initialFiles;
    const nextTests =
      input.testCases ?? [...existing.sampleTests, ...existing.hiddenTests];

    if (nextPublished) {
      if (nextFiles.length === 0) {
        throw new Error('At least one starter file is required before publishing.');
      }
      if (nextTests.length === 0) {
        throw new Error('At least one test case is required before publishing.');
      }
    }

    return problemRepository.updateAdmin(id, input);
  },

  async deleteAdminProblem(id: string): Promise<void> {
    return problemRepository.deleteAdmin(id);
  },
};
