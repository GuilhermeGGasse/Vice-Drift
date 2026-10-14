import type { FormEvent } from "react";

import type { Research } from "@/types/research";

interface ResearchSectionProps {
  researchItems: Research[];
  researchQuery: string;
  researchLoading: boolean;
  researchCreating: boolean;

  onResearchQueryChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onDeleteResearch: (id: string) => void;
}

export default function ResearchSection({
  researchItems,
  researchQuery,
  researchLoading,
  researchCreating,
  onResearchQueryChange,
  onSubmit,
  onDeleteResearch,
}: ResearchSectionProps) {
  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-950 p-5 md:col-span-3">
      <div className="mb-5">
        <h2 className="text-lg font-medium">
          Research
        </h2>

        <p className="mt-1 text-sm text-zinc-400">
          Research the GTA 6 knowledge base for this project.
        </p>
      </div>

      <form
        onSubmit={onSubmit}
        className="mb-6 flex gap-3"
      >
        <input
          type="text"
          value={researchQuery}
          onChange={(event) =>
            onResearchQueryChange(
              event.target.value
            )
          }
          placeholder="What do you want to research?"
          className="flex-1 rounded-lg border border-zinc-800 bg-black px-4 py-3 text-white outline-none focus:border-fuchsia-500"
        />

        <button
          type="submit"
          disabled={
            researchCreating ||
            !researchQuery.trim()
          }
          className="w-full rounded-lg bg-fuchsia-500 px-5 py-3 font-medium text-white transition hover:bg-fuchsia-400 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
        >
          {researchCreating
            ? "Researching..."
            : "Research"}
        </button>
      </form>

      {researchLoading ? (
        <p className="text-sm text-zinc-500">
          Loading research...
        </p>
      ) : researchItems.length === 0 ? (
        <p className="text-sm text-zinc-500">
          No research yet.
        </p>
      ) : (
        <div className="space-y-4">
          {researchItems.map((item) => (
            <article
              key={item.id}
              id={`research-${item.id}`}
              className="scroll-mt-24 rounded-lg border border-zinc-800 bg-black p-4 transition"
            >
              <div className="mb-3 flex items-center justify-between gap-4">
                <h3 className="font-medium">
                  {item.query}
                </h3>

                <div className="flex items-center gap-3">
                  <span className="text-xs uppercase text-zinc-500">
                    {item.status}
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      onDeleteResearch(item.id)
                    }
                    className="text-xs text-red-400 transition hover:text-red-300"
                  >
                    Delete
                  </button>
                </div>
              </div>

              {item.result && (
                <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-300">
                  {item.result}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}