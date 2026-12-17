export default function SettingsLoading() {
  return (
    <div className="relative z-10 min-h-screen bg-transparent">
      <div className="mx-auto flex h-12 max-w-[1920px] items-center border-b border-zinc-800/80 bg-zinc-950/75 px-4 backdrop-blur-md sm:px-6">
        <span className="text-xs font-medium text-zinc-500">← Back</span>
      </div>
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-[1920px] flex-col lg:flex-row">
        <aside className="w-full shrink-0 border-b border-zinc-800/90 bg-zinc-950/70 px-4 py-6 lg:w-64 lg:border-b-0 lg:border-r lg:px-5">
          <div className="space-y-2.5">
            <div className="lp-shimmer h-3 w-16 rounded" />
            <div className="lp-shimmer h-8 w-full rounded-xl" />
            <div className="lp-shimmer h-8 w-full rounded-xl" />
            <div className="lp-shimmer h-8 w-full rounded-xl" />
          </div>
        </aside>
        <div className="flex-1 p-6">
          <div className="max-w-4xl space-y-5">
            <div className="lp-shimmer h-28 rounded-2xl border border-zinc-800/60" />
            <div className="lp-shimmer h-40 rounded-2xl border border-zinc-800/60" />
          </div>
        </div>
      </div>
    </div>
  );
}
