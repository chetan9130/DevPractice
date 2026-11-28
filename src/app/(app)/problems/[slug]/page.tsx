import { notFound } from 'next/navigation';
import IDEWorkspace from '@/features/workspace/components/IDEWorkspace';
import { problemService } from '@/server/services/problem.service';

export default async function ProblemWorkspacePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const challenge = await problemService.getProblemBySlug(slug);

  if (!challenge) {
    notFound();
  }

  return <IDEWorkspace initialChallenge={challenge} initialChallengeId={challenge.id} />;
}
