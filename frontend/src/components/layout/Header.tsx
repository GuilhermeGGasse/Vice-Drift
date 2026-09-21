export default function Header() {
  return (
    <header className="flex h-16 items-center justify-between border-b border-zinc-800 px-8">
      <div>
        <span className="text-sm text-zinc-500">
          Workspace
        </span>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          className="rounded-lg border border-zinc-800 px-3 py-2 text-sm text-zinc-400 transition hover:border-zinc-700 hover:text-white"
        >
          Search
        </button>

        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-800 text-sm font-medium text-white">
          U
        </div>
      </div>
    </header>
  );
}