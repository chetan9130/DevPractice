import { redirect } from 'next/navigation';

export default function ProjectsPage() {
  redirect('/dashboard?tab=Projects');
}
