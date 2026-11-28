export default function ProblemsLoading() {
  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6 animate-pulse">
      <div className="h-8 w-40 rounded-lg bg-[#E4E0EC] dark:bg-white/10" />
      <div className="flex gap-2">
        <div className="h-9 w-32 rounded-xl bg-[#E4E0EC] dark:bg-white/10" />
        <div className="h-9 w-28 rounded-xl bg-[#E4E0EC] dark:bg-white/10" />
        <div className="h-9 w-20 rounded-xl bg-[#E4E0EC] dark:bg-white/10" />
      </div>
      <div className="h-64 w-full rounded-2xl bg-[#E4E0EC]/70 dark:bg-white/10" />
    </div>
  );
}
