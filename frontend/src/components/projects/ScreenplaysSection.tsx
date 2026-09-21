import type { FormEvent } from "react";

import Link from "next/link";

import type { Idea } from "@/types/idea";
import type { Screenplay } from "@/types/screenplay";

interface ScreenplaysSectionProps {
  screenplays: Screenplay[];
  ideas: Idea[];

  screenplayPrompt: string;
  selectedIdeaId: string;

  screenplaysLoading: boolean;
  screenplayGenerating: boolean;

  onScreenplayPromptChange: (
    value: string
  ) => void;

  onSelectedIdeaChange: (
    value: string
  ) => void;

  onDeleteScreenplay: (
    id: string
  ) => void;

  onSubmit: (
    event: FormEvent<HTMLFormElement>
  ) => void;

  onStatusChange: (
    id: string,
    status: "draft" | "saved" | "discarded"
  ) => void;
}

export default function ScreenplaysSection({
  screenplays,
  ideas,

  screenplayPrompt,
  selectedIdeaId,

  screenplaysLoading,
  screenplayGenerating,

  onScreenplayPromptChange,
  onSelectedIdeaChange,

  onDeleteScreenplay,
  onSubmit,
  onStatusChange,
}: ScreenplaysSectionProps) {
  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5 md:col-span-3">
      <div className="mb-5">
        <h2 className="text-lg font-medium">
          Screenplays
        </h2>

        <p className="mt-1 text-sm text-zinc-400">
          Generate creator-facing scripts grounded in
          the GTA 6 knowledge base.
        </p>
      </div>

      <form
        onSubmit={onSubmit}
        className="mb-6 space-y-3"
      >
        <select
          value={selectedIdeaId}
          onChange={(event) =>
            onSelectedIdeaChange(
              event.target.value
            )
          }
          className="w-full rounded-lg border border-zinc-800 bg-black px-4 py-3 text-white outline-none focus:border-fuchsia-500"
        >
          <option value="">
            No specific idea
          </option>

          {ideas.map((idea) => (
            <option
              key={idea.id}
              value={idea.id}
            >
              {idea.title}
            </option>
          ))}
        </select>

        <textarea
          value={screenplayPrompt}
          onChange={(event) =>
            onScreenplayPromptChange(
              event.target.value
            )
          }
          placeholder="Describe the screenplay you want to create..."
          rows={4}
          className="w-full resize-y rounded-lg border border-zinc-800 bg-black px-4 py-3 text-white outline-none focus:border-fuchsia-500"
        />

        <button
          type="submit"
          disabled={
            screenplayGenerating ||
            !screenplayPrompt.trim()
          }
          className="w-full rounded-lg bg-fuchsia-500 px-5 py-3 font-medium text-white transition hover:bg-fuchsia-400 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
        >
          {screenplayGenerating
            ? "Generating..."
            : "Generate screenplay"}
        </button>
      </form>

      {screenplaysLoading ? (
        <p className="text-sm text-zinc-500">
          Loading screenplays...
        </p>
      ) : screenplays.length === 0 ? (
        <p className="text-sm text-zinc-500">
          No screenplays yet.
        </p>
      ) : (
        <div className="space-y-4">
          {screenplays.map((screenplay) => (
            <article
              key={screenplay.id}
              id={`screenplay-${screenplay.id}`}
              className="scroll-mt-24 rounded-lg border border-zinc-800 bg-black p-4 transition"
            >
              <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h3 className="break-words font-medium">
                    {screenplay.title}
                  </h3>
                </div>

                <div className="flex shrink-0 gap-3">
                  <Link
                    href={`/screenplays/${screenplay.id}`}
                    className="text-xs text-zinc-400 transition hover:text-fuchsia-300"
                  >
                    Edit
                  </Link>

                  <button
                    type="button"
                    onClick={() =>
                      onDeleteScreenplay(
                        screenplay.id
                      )
                    }
                    className="text-xs text-red-500 transition hover:text-red-400"
                  >
                    Delete
                  </button>
                </div>
              </div>

              <div className="whitespace-pre-wrap break-words text-sm leading-6 text-zinc-300">
                {screenplay.content}
              </div>

              <div className="mt-4 flex flex-col gap-2 border-t border-zinc-900 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-xs uppercase text-zinc-500">
                  Status
                </span>

                <select
                  value={screenplay.status}
                  onChange={(event) =>
                    onStatusChange(
                      screenplay.id,
                      event.target.value as
                        | "draft"
                        | "saved"
                        | "discarded"
                    )
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-300 outline-none focus:border-fuchsia-500 sm:w-auto"
                >
                  {screenplay.status ===
                    "generated" && (
                    <option
                      value="generated"
                      disabled
                    >
                      Generated
                    </option>
                  )}

                  <option value="draft">
                    Draft
                  </option>

                  <option value="saved">
                    Saved
                  </option>

                  <option value="discarded">
                    Discarded
                  </option>
                </select>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}