import { NextRequest, NextResponse } from 'next/server';
import { requireAdminUser } from '@/server/auth';
import {
  extractChallengeFromZipBuffer,
  fetchGitHubRepoZip,
  persistImportedChallenge,
} from '@/server/services/challenge-import.service';

export async function POST(req: NextRequest) {
  const auth = await requireAdminUser();
  if (auth.status === 401) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (auth.status === 403 || !auth.user) {
    return NextResponse.json({ error: 'Admin access required.' }, { status: 403 });
  }

  const contentType = req.headers.get('content-type') || '';

  try {
    // 1. Multipart ZIP upload
    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file');
      const publish = formData.get('publish') !== 'false';

      if (!(file instanceof File)) {
        return NextResponse.json({ error: 'A .zip file field named "file" is required.' }, { status: 400 });
      }

      if (!file.name.toLowerCase().endsWith('.zip')) {
        return NextResponse.json({ error: 'Only .zip challenge archives are supported.' }, { status: 400 });
      }

      const bytes = new Uint8Array(await file.arrayBuffer());
      const fallbackSlug = file.name.replace(/\.zip$/i, '');
      const extracted = extractChallengeFromZipBuffer(bytes, fallbackSlug);
      if (!extracted.ok) {
        return NextResponse.json({ error: extracted.error }, { status: 400 });
      }

      const result = await persistImportedChallenge({
        pkg: extracted.data,
        sourceType: 'zip',
        sourceRef: file.name,
        adminUserId: auth.user.id,
        publish,
      });

      return NextResponse.json({ imported: result }, { status: 201 });
    }

    // 2. JSON GitHub URL import
    const body = await req.json();
    const githubUrl = typeof body.githubUrl === 'string' ? body.githubUrl : '';
    const branch = typeof body.branch === 'string' ? body.branch : 'main';
    const publish = body.publish !== false;

    if (!githubUrl) {
      return NextResponse.json(
        { error: 'Provide either a multipart .zip upload or a JSON { githubUrl }.' },
        { status: 400 }
      );
    }

    const downloaded = await fetchGitHubRepoZip(githubUrl, branch);
    if (!downloaded.ok) {
      return NextResponse.json({ error: downloaded.error }, { status: 400 });
    }

    const extracted = extractChallengeFromZipBuffer(downloaded.bytes, downloaded.slug);
    if (!extracted.ok) {
      return NextResponse.json({ error: extracted.error }, { status: 400 });
    }

    const result = await persistImportedChallenge({
      pkg: extracted.data,
      sourceType: 'github',
      sourceRef: `${downloaded.normalizedUrl}@${branch}`,
      adminUserId: auth.user.id,
      publish,
    });

    return NextResponse.json({ imported: result }, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Challenge import failed.' },
      { status: 500 }
    );
  }
}
