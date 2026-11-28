import ProblemsExplorer from '@/features/problems/components/ProblemsExplorer';
import { problemListFilterSchema } from '@/lib/validation/problem';
import { getAuthUser } from '@/server/auth';
import { problemService } from '@/server/services/problem.service';

export default async function ProblemsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const rawParams = await searchParams;
  const parsed = problemListFilterSchema.safeParse({
    category: typeof rawParams.category === 'string' ? rawParams.category : undefined,
    difficulty: typeof rawParams.difficulty === 'string' ? rawParams.difficulty : undefined,
    language: typeof rawParams.language === 'string' ? rawParams.language : undefined,
    search: typeof rawParams.search === 'string' ? rawParams.search : undefined,
    page: typeof rawParams.page === 'string' ? rawParams.page : undefined,
  });

  const filters = parsed.success
    ? parsed.data
    : problemListFilterSchema.parse({});

  const user = await getAuthUser();
  let items = [] as Awaited<ReturnType<typeof problemService.listProblems>>['items'];
  let total = 0;
  let errorMessage: string | null = null;

  try {
    const result = await problemService.listProblems(filters, user?.id);
    items = result.items;
    total = result.total;
  } catch (err: any) {
    errorMessage = err?.message || 'Failed to load problems.';
  }

  return (
    <ProblemsExplorer
      items={items}
      total={total}
      filters={filters}
      errorMessage={errorMessage}
    />
  );
}
