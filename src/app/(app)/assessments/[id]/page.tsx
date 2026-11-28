import IDEWorkspace from '@/features/workspace/components/IDEWorkspace';

export default async function AssessmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <IDEWorkspace
      assessmentMode={{
        id,
        company: `Proctored Assessment (${id})`,
        duration: '90 Minutes',
        durationMinutes: 90,
        passingScore: '75%',
        badge: 'Proctored',
        startedAt: Date.now(),
      }}
    />
  );
}
