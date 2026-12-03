'use client';

import React, { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import {
  PROBLEM_CATEGORIES,
  PROBLEM_CATEGORY_LABELS,
  PROBLEM_DIFFICULTIES,
  PROBLEM_MODES,
  SUPPORTED_LANGUAGES,
  problemInputSchema,
} from '@/lib/validation/problem';
import { IDEFile, ProblemCategory, ProblemDifficulty, ProblemMode, SupportedLanguage, TestCase } from '@/types/ide';
import {
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  XCircle,
  Loader2,
  AlertCircle,
  Eye,
  EyeOff,
  Save,
  X,
  Upload,
  FolderGit2,
} from 'lucide-react';

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), {
  ssr: false,
  loading: () => (
    <div className="h-64 w-full rounded-xl bg-[#F8F6FC] dark:bg-[#0B0914] animate-pulse" />
  ),
});

interface AdminProblem {
  id: string;
  slug: string;
  title: string;
  description: string;
  instructions: string;
  language: SupportedLanguage;
  difficulty: ProblemDifficulty;
  category: ProblemCategory;
  mode: ProblemMode;
  tags: string[];
  initialFiles: IDEFile[];
  sampleTests: TestCase[];
  hiddenTests: TestCase[];
  aiEnabled: boolean;
  isPublished: boolean;
  updatedAt: string;
}

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const DEFAULT_STARTER_FILE = (lang: SupportedLanguage): IDEFile => {
  const extMap: Record<SupportedLanguage, string> = {
    javascript: 'index.js',
    typescript: 'index.ts',
    python: 'main.py',
    java: 'Main.java',
    c: 'main.c',
    cpp: 'main.cpp',
  };
  return {
    id: `file-${Date.now()}`,
    name: extMap[lang],
    path: `src/${extMap[lang]}`,
    language: lang,
    content: '// Paste buggy starter code here\n',
  };
};

export default function AdminProblemsManager() {
  const [problems, setProblems] = useState<AdminProblem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Form modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);

  // Form fields
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [category, setCategory] = useState<ProblemCategory>('web-development');
  const [difficulty, setDifficulty] = useState<ProblemDifficulty>('Easy');
  const [mode, setMode] = useState<ProblemMode>('debugging');
  const [language, setLanguage] = useState<SupportedLanguage>('javascript');
  const [tagsText, setTagsText] = useState('');
  const [aiEnabled, setAiEnabled] = useState(true);
  const [isPublished, setIsPublished] = useState(false);
  const [files, setFiles] = useState<IDEFile[]>([DEFAULT_STARTER_FILE('javascript')]);
  const [activeFileIdx, setActiveFileIdx] = useState(0);
  const [testCases, setTestCases] = useState<TestCase[]>([]);

  // Delete confirm
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Phase 1: ZIP / GitHub challenge import panel state
  const [importOpen, setImportOpen] = useState(false);
  const [importMode, setImportMode] = useState<'zip' | 'github'>('zip');
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importGithubUrl, setImportGithubUrl] = useState('');
  const [importBranch, setImportBranch] = useState('main');
  const [importPublish, setImportPublish] = useState(true);
  const [importing, setImporting] = useState(false);

  const handleImportChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setImporting(true);

    try {
      let res: Response;
      if (importMode === 'zip') {
        if (!importFile) {
          setError('Select a .zip challenge archive first.');
          setImporting(false);
          return;
        }
        const fd = new FormData();
        fd.append('file', importFile);
        fd.append('publish', String(importPublish));
        res = await fetch('/api/admin/problems/import', { method: 'POST', body: fd });
      } else {
        if (!importGithubUrl.trim()) {
          setError('Enter a public GitHub repository URL.');
          setImporting(false);
          return;
        }
        res = await fetch('/api/admin/problems/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            githubUrl: importGithubUrl.trim(),
            branch: importBranch.trim() || 'main',
            publish: importPublish,
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Import failed.');
      }

      const imp = data.imported;
      setSuccessMsg(
        `Imported "${imp.title}" (v${imp.version}) — Stack: ${imp.detectedStack.join(', ')} • ${imp.starterFileCount} starter files • ${imp.publicTestCount} public / ${imp.privateTestCount} private tests.`
      );
      setImportFile(null);
      setImportGithubUrl('');
      setImportOpen(false);
      await fetchProblems();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Challenge import failed.');
    } finally {
      setImporting(false);
    }
  };

  const fetchProblems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/problems');
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load problems.');
      }
      setProblems(data.problems || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load problems.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProblems();
  }, [fetchProblems]);

  const openCreateForm = () => {
    setEditingId(null);
    setTitle('');
    setSlug('');
    setSlugTouched(false);
    setDescription('');
    setInstructions('');
    setCategory('web-development');
    setDifficulty('Easy');
    setMode('debugging');
    setLanguage('javascript');
    setTagsText('');
    setAiEnabled(true);
    setIsPublished(false);
    setFiles([DEFAULT_STARTER_FILE('javascript')]);
    setActiveFileIdx(0);
    setTestCases([{ id: `tc-${Date.now()}`, name: 'Sample Test 1', input: '', expectedOutput: '', isHidden: false }]);
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  };

  const openEditForm = (p: AdminProblem) => {
    setEditingId(p.id);
    setTitle(p.title);
    setSlug(p.slug);
    setSlugTouched(true);
    setDescription(p.description);
    setInstructions(p.instructions || '');
    setCategory(p.category || 'web-development');
    setDifficulty(p.difficulty);
    setMode(p.mode);
    setLanguage(p.language);
    setTagsText((p.tags || []).join(', '));
    setAiEnabled(p.aiEnabled);
    setIsPublished(p.isPublished);
    setFiles(p.initialFiles.length > 0 ? p.initialFiles : [DEFAULT_STARTER_FILE(p.language)]);
    setActiveFileIdx(0);
    setTestCases([
      ...p.sampleTests.map((t) => ({ ...t, isHidden: false })),
      ...p.hiddenTests.map((t) => ({ ...t, isHidden: true })),
    ]);
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  };

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!slugTouched) {
      setSlug(toSlug(val));
    }
  };

  const handleAddFile = () => {
    const newFile: IDEFile = {
      id: `file-${Date.now()}`,
      name: `file${files.length + 1}.js`,
      path: `src/file${files.length + 1}.js`,
      language,
      content: '',
    };
    setFiles((prev) => [...prev, newFile]);
    setActiveFileIdx(files.length);
  };

  const handleRemoveFile = (idx: number) => {
    if (files.length <= 1) return;
    setFiles((prev) => prev.filter((_, i) => i !== idx));
    setActiveFileIdx(0);
  };

  const handleAddTestCase = (isHidden: boolean) => {
    setTestCases((prev) => [
      ...prev,
      {
        id: `tc-${Date.now()}-${prev.length}`,
        name: `${isHidden ? 'Hidden' : 'Sample'} Test ${prev.length + 1}`,
        input: '',
        expectedOutput: '',
        isHidden,
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});
    setSuccessMsg(null);

    const payload = {
      title: title.trim(),
      slug: slug.trim(),
      description: description.trim(),
      instructions: instructions.trim(),
      category,
      difficulty,
      mode,
      language,
      tags: tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      initialFiles: files,
      testCases,
      aiEnabled,
      isPublished,
    };

    const parsed = problemInputSchema.safeParse(payload);
    if (!parsed.success) {
      setFieldErrors(parsed.error.flatten().fieldErrors as Record<string, string[]>);
      setFormError(parsed.error.issues[0]?.message || 'Please fix the highlighted fields.');
      return;
    }

    setSaving(true);
    try {
      const url = editingId ? `/api/admin/problems/${editingId}` : '/api/admin/problems';
      const method = editingId ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        throw new Error(data.error || 'Failed to save problem.');
      }
      setFormOpen(false);
      setSuccessMsg(editingId ? 'Problem updated successfully.' : 'Problem created successfully.');
      await fetchProblems();
    } catch (err: any) {
      setFormError(err?.message || 'Error saving problem.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (p: AdminProblem) => {
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/admin/problems/${p.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPublished: !p.isPublished }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update publish status.');
      }
      setSuccessMsg(`"${p.title}" is now ${!p.isPublished ? 'published' : 'unpublished'}.`);
      await fetchProblems();
    } catch (err: any) {
      setError(err?.message || 'Unable to toggle publish status.');
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/admin/problems/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to delete problem.');
      }
      setConfirmDeleteId(null);
      setSuccessMsg('Problem deleted.');
      await fetchProblems();
    } catch (err: any) {
      setError(err?.message || 'Error deleting problem.');
    }
  };

  const activeFile = files[activeFileIdx] || files[0];

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#353148] dark:text-white">
            Admin — Problem Management
          </h1>
          <p className="text-sm text-[#8E8A9C] dark:text-slate-400 mt-1">
            Create, edit, and publish debugging challenges with starter files and hidden grading tests.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setImportOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-[#16142C] hover:bg-slate-50 dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 text-sm font-semibold transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4 text-[#5B46F6]" />
            <span>Import ZIP / GitHub</span>
          </button>
          <button
            onClick={openCreateForm}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#5B46F6] hover:bg-[#4C38E0] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Problem</span>
          </button>
        </div>
      </div>

      {/* ZIP / GitHub Import Panel */}
      {importOpen && (
        <form
          onSubmit={handleImportChallenge}
          className="rounded-2xl bg-white dark:bg-[#121026] border border-slate-200 dark:border-white/10 p-5 space-y-4 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Import Challenge Package (Phase 1)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Supports optional <code className="font-mono">challenge.yaml</code>, <code className="font-mono">starter/</code>, <code className="font-mono">tests-public/</code>, and protected <code className="font-mono">author-private/</code> hidden tests.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setImportMode('zip')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                importMode === 'zip'
                  ? 'bg-[#5B46F6] text-white border-[#5B46F6]'
                  : 'bg-slate-50 dark:bg-white/5 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload .zip</span>
            </button>
            <button
              type="button"
              onClick={() => setImportMode('github')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                importMode === 'github'
                  ? 'bg-[#5B46F6] text-white border-[#5B46F6]'
                  : 'bg-slate-50 dark:bg-white/5 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10'
              }`}
            >
              <FolderGit2 className="w-3.5 h-3.5" />
              <span>GitHub Repository</span>
            </button>
          </div>

          {importMode === 'zip' ? (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Challenge Archive (.zip, max 15MB)
              </label>
              <input
                type="file"
                accept=".zip"
                onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                className="block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#5B46F6]/10 file:text-[#5B46F6] hover:file:bg-[#5B46F6]/20"
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Public GitHub Repository URL
                </label>
                <input
                  type="url"
                  value={importGithubUrl}
                  onChange={(e) => setImportGithubUrl(e.target.value)}
                  placeholder="https://github.com/owner/repo"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white outline-none focus:border-[#5B46F6]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Branch
                </label>
                <input
                  type="text"
                  value={importBranch}
                  onChange={(e) => setImportBranch(e.target.value)}
                  placeholder="main"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white outline-none focus:border-[#5B46F6]"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-white/10">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={importPublish}
                onChange={(e) => setImportPublish(e.target.checked)}
                className="rounded border-slate-300 text-[#5B46F6] focus:ring-[#5B46F6]"
              />
              <span>Publish immediately after import</span>
            </label>

            <button
              type="submit"
              disabled={importing}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#5B46F6] hover:bg-[#4C38E0] text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              {importing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Validating &amp; Importing...</span>
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import Challenge</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Alerts */}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Problems Table */}
      <div className="rounded-2xl bg-white dark:bg-[#121026] border border-[#E4E0EC] dark:border-white/10 overflow-hidden shadow-xs">
        {loading ? (
          <div className="p-6 space-y-3 animate-pulse">
            <div className="h-6 w-full rounded bg-[#E4E0EC] dark:bg-white/10" />
            <div className="h-6 w-full rounded bg-[#E4E0EC]/70 dark:bg-white/10" />
            <div className="h-6 w-full rounded bg-[#E4E0EC]/50 dark:bg-white/10" />
          </div>
        ) : problems.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#8E8A9C] dark:text-slate-400">
            No problems created yet. Click <strong>New Problem</strong> to add your first challenge.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F8F6FC] dark:bg-white/[0.03] border-b border-[#E4E0EC] dark:border-white/10 text-xs uppercase text-[#8E8A9C] dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-semibold">Title</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Difficulty</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Updated</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E0EC] dark:divide-white/10">
                {problems.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F8F6FC]/60 dark:hover:bg-white/[0.02]">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#353148] dark:text-white">{p.title}</div>
                      <div className="text-xs font-mono text-[#8E8A9C]">{p.slug}</div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {PROBLEM_CATEGORY_LABELS[p.category] || p.category}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                          p.difficulty === 'Easy'
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : p.difficulty === 'Medium'
                            ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                            : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {p.difficulty}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => handleTogglePublish(p)}
                        className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full cursor-pointer ${
                          p.isPublished
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : 'bg-slate-500/10 text-[#8E8A9C] dark:text-slate-400'
                        }`}
                      >
                        {p.isPublished ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        <span>{p.isPublished ? 'Published' : 'Draft'}</span>
                      </button>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#8E8A9C]">
                      {new Date(p.updatedAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => openEditForm(p)}
                          className="p-1.5 rounded-lg hover:bg-[#E4E0EC]/50 dark:hover:bg-white/10 text-[#7038F0] dark:text-[#A78BFA]"
                          title="Edit"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        {confirmDeleteId === p.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => handleDelete(p.id)}
                              className="px-2 py-1 rounded bg-rose-600 text-white text-xs font-semibold"
                            >
                              Confirm
                            </button>
                            <button
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded bg-slate-200 dark:bg-white/10 text-xs"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmDeleteId(p.id)}
                            className="p-1.5 rounded-lg hover:bg-rose-500/10 text-rose-500"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#121026] border border-[#E4E0EC] dark:border-white/10 p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E4E0EC] dark:border-white/10 pb-3">
              <h2 className="text-lg font-bold text-[#353148] dark:text-white">
                {editingId ? 'Edit Problem' : 'Create New Problem'}
              </h2>
              <button type="button" onClick={() => setFormOpen(false)} className="p-1 text-[#8E8A9C]">
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2">
                <XCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F8F6FC] dark:bg-[#1B1939] border border-[#E4E0EC] dark:border-white/10 text-sm"
                  placeholder="Fix Broken Express Auth Middleware"
                />
                {fieldErrors.title && <p className="text-xs text-rose-500 mt-1">{fieldErrors.title[0]}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Slug</label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(toSlug(e.target.value));
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#F8F6FC] dark:bg-[#1B1939] border border-[#E4E0EC] dark:border-white/10 text-sm font-mono"
                  placeholder="fix-broken-express-auth"
                />
                {fieldErrors.slug && <p className="text-xs text-rose-500 mt-1">{fieldErrors.slug[0]}</p>}
              </div>
            </div>

            <div className="grid sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ProblemCategory)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F8F6FC] dark:bg-[#1B1939] border border-[#E4E0EC] dark:border-white/10 text-sm"
                >
                  {PROBLEM_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {PROBLEM_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Difficulty</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as ProblemDifficulty)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F8F6FC] dark:bg-[#1B1939] border border-[#E4E0EC] dark:border-white/10 text-sm"
                >
                  {PROBLEM_DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F8F6FC] dark:bg-[#1B1939] border border-[#E4E0EC] dark:border-white/10 text-sm"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Mode</label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as ProblemMode)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F8F6FC] dark:bg-[#1B1939] border border-[#E4E0EC] dark:border-white/10 text-sm"
                >
                  {PROBLEM_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Description (Markdown)</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#F8F6FC] dark:bg-[#1B1939] border border-[#E4E0EC] dark:border-white/10 text-sm"
              />
              {fieldErrors.description && (
                <p className="text-xs text-rose-500 mt-1">{fieldErrors.description[0]}</p>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Instructions (one per line)</label>
                <textarea
                  rows={2}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F8F6FC] dark:bg-[#1B1939] border border-[#E4E0EC] dark:border-white/10 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Tags (comma-separated)</label>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="express, auth, jwt"
                  className="w-full px-3 py-2 rounded-xl bg-[#F8F6FC] dark:bg-[#1B1939] border border-[#E4E0EC] dark:border-white/10 text-sm"
                />
              </div>
            </div>

            {/* Starter Files (Monaco) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold">Starter Code Files (Buggy Code)</label>
                <button
                  type="button"
                  onClick={handleAddFile}
                  className="text-xs font-semibold text-[#7038F0] hover:underline"
                >
                  + Add File
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {files.map((f, idx) => (
                  <div
                    key={f.id}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border ${
                      idx === activeFileIdx
                        ? 'border-[#7038F0] bg-[#7038F0]/10 text-[#7038F0]'
                        : 'border-[#E4E0EC] dark:border-white/10'
                    }`}
                  >
                    <input
                      type="text"
                      value={f.name}
                      onClick={() => setActiveFileIdx(idx)}
                      onChange={(e) =>
                        setFiles((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, name: e.target.value, path: `src/${e.target.value}` }
                              : item
                          )
                        )
                      }
                      className="bg-transparent outline-none w-28 font-mono"
                    />
                    {files.length > 1 && (
                      <button type="button" onClick={() => handleRemoveFile(idx)}>
                        <X className="w-3 h-3 text-rose-500" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {activeFile && (
                <div className="h-56 rounded-xl overflow-hidden border border-[#E4E0EC] dark:border-white/10">
                  <MonacoEditor
                    height="100%"
                    language={activeFile.language}
                    value={activeFile.content}
                    theme="vs-dark"
                    onChange={(val) =>
                      setFiles((prev) =>
                        prev.map((item, i) =>
                          i === activeFileIdx ? { ...item, content: val ?? '' } : item
                        )
                      )
                    }
                  />
                </div>
              )}
              {fieldErrors.initialFiles && (
                <p className="text-xs text-rose-500">{fieldErrors.initialFiles[0]}</p>
              )}
            </div>

            {/* Test Cases */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold">Test Cases (Sample & Hidden)</label>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => handleAddTestCase(false)}
                    className="text-xs font-semibold text-[#7038F0] hover:underline"
                  >
                    + Sample Test
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddTestCase(true)}
                    className="text-xs font-semibold text-amber-600 hover:underline"
                  >
                    + Hidden Test
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                {testCases.map((tc, idx) => (
                  <div
                    key={tc.id}
                    className="grid sm:grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-[#F8F6FC] dark:bg-[#1B1939] border border-[#E4E0EC] dark:border-white/10"
                  >
                    <input
                      type="text"
                      placeholder="Test name"
                      value={tc.name}
                      onChange={(e) =>
                        setTestCases((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                        )
                      }
                      className="sm:col-span-3 px-2 py-1 rounded bg-white dark:bg-[#121026] text-xs"
                    />
                    <input
                      type="text"
                      placeholder="stdin"
                      value={tc.input}
                      onChange={(e) =>
                        setTestCases((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, input: e.target.value } : item))
                        )
                      }
                      className="sm:col-span-3 px-2 py-1 rounded bg-white dark:bg-[#121026] text-xs font-mono"
                    />
                    <input
                      type="text"
                      placeholder="Expected stdout"
                      value={tc.expectedOutput}
                      onChange={(e) =>
                        setTestCases((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, expectedOutput: e.target.value } : item
                          )
                        )
                      }
                      className="sm:col-span-3 px-2 py-1 rounded bg-white dark:bg-[#121026] text-xs font-mono"
                    />
                    <label className="sm:col-span-2 flex items-center gap-1.5 text-xs">
                      <input
                        type="checkbox"
                        checked={Boolean(tc.isHidden)}
                        onChange={(e) =>
                          setTestCases((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, isHidden: e.target.checked } : item
                            )
                          )
                        }
                      />
                      <span>Hidden</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setTestCases((prev) => prev.filter((_, i) => i !== idx))}
                      className="sm:col-span-1 text-rose-500 justify-self-end"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
              {fieldErrors.testCases && (
                <p className="text-xs text-rose-500">{fieldErrors.testCases[0]}</p>
              )}
            </div>

            {/* Toggles & Submit */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#E4E0EC] dark:border-white/10">
              <div className="flex items-center gap-5 text-xs font-semibold">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={aiEnabled}
                    onChange={(e) => setAiEnabled(e.target.checked)}
                  />
                  <span>AI Chatbot Enabled</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPublished}
                    onChange={(e) => setIsPublished(e.target.checked)}
                  />
                  <span>Publish Immediately</span>
                </label>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#E4E0EC] dark:border-white/10 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#7038F0] hover:bg-[#5E26E5] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{editingId ? 'Save Changes' : 'Create Problem'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
