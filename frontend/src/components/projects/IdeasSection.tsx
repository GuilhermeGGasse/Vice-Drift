import type { FormEvent } from "react";

import type {
  Idea,
  IdeaType,
} from "@/types/idea";

import type { Research } from "@/types/research";

interface IdeasSectionProps {
  ideas: Idea[];
  researchItems: Research[];

  ideaPrompt: string;
  ideaType: IdeaType;
  selectedResearchId: string;

  ideasLoading: boolean;
  ideaGenerating: boolean;

  editingIdeaId: string | null;
  editingIdeaTitle: string;
  editingIdeaDescription: string;

  onIdeaPromptChange: (value: string) => void;
  onIdeaTypeChange: (value: IdeaType) => void;
  onSelectedResearchChange: (value: string) => void;

  onSubmit: (event: FormEvent<HTMLFormElement>) => void;

  onStartEditing: (idea: Idea) => void;
  onCancelEditing: () => void;

  onEditingTitleChange: (value: string) => void;
  onEditingDescriptionChange: (value: string) => void;

  onSaveIdea: (id: string) => void;
  onDeleteIdea: (id: string) => void;
  onStatusChange: (
    id: string,
    status: "draft" | "saved" | "discarded"
  ) => void;
}

export default function IdeasSection({
  ideas,
  researchItems,

  ideaPrompt,
  ideaType,
  selectedResearchId,

  ideasLoading,
  ideaGenerating,

  editingIdeaId,
  editingIdeaTitle,
  editingIdeaDescription,

  onIdeaPromptChange,
  onIdeaTypeChange,
  onSelectedResearchChange,

  onSubmit,

  onStartEditing,
  onCancelEditing,

  onEditingTitleChange,
  onEditingDescriptionChange,

  onSaveIdea,
  onDeleteIdea,
  onStatusChange,
}: IdeasSectionProps) {
  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5 md:col-span-3">
      <div className="mb-5">
        <h2 className="text-lg font-medium">
          Ideas
        </h2>

        <p className="mt-1 text-sm text-zinc-400">
          Generate content ideas using the GTA 6 knowledge base.
        </p>
      </div>

      <form
        onSubmit={onSubmit}
        className="mb-6 space-y-3"
      >
        <textarea
          value={ideaPrompt}
          onChange={(event) =>
            onIdeaPromptChange(
              event.target.value
            )
          }
          placeholder="Describe the kind of content idea you want..."
          rows={3}
          className="w-full resize-y rounded-lg border border-zinc-800 bg-black px-4 py-3 text-white outline-none focus:border-fuchsia-500"
        />

        <select
          value={selectedResearchId}
          onChange={(event) =>
            onSelectedResearchChange(
              event.target.value
            )
          }
          className="w-full rounded-lg border border-zinc-800 bg-black px-4 py-3 text-white outline-none focus:border-fuchsia-500"
        >
          <option value="">
            No specific research
          </option>

          {researchItems.map((research) => (
            <option
              key={research.id}
              value={research.id}
            >
              {research.query}
            </option>
          ))}
        </select>

        <div className="flex flex-col gap-3 sm:flex-row">
          <select
            value={ideaType}
            onChange={(event) =>
              onIdeaTypeChange(
                event.target.value as IdeaType
              )
            }
            className="w-full rounded-lg border border-zinc-800 bg-black px-4 py-3 text-white outline-none focus:border-fuchsia-500 sm:w-auto"
          >
            <option value="other">
              Other
            </option>

            <option value="informative">
              Informative
            </option>

            <option value="visual">
              Visual
            </option>

            <option value="action">
              Action
            </option>

            <option value="ambient">
              Ambient
            </option>

            <option value="showcase">
              Showcase
            </option>

            <option value="reaction">
              Reaction
            </option>

            <option value="comparison">
              Comparison
            </option>
          </select>

          <button
            type="submit"
            disabled={
              ideaGenerating ||
              !ideaPrompt.trim()
            }
            className="w-full rounded-lg bg-fuchsia-500 px-5 py-3 font-medium text-white transition hover:bg-fuchsia-400 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            {ideaGenerating
              ? "Generating..."
              : "Generate idea"}
          </button>
        </div>
      </form>

      {ideasLoading ? (
        <p className="text-sm text-zinc-500">
          Loading ideas...
        </p>
      ) : ideas.length === 0 ? (
        <p className="text-sm text-zinc-500">
          No ideas yet.
        </p>
      ) : (
        <div className="space-y-4">
          {ideas.map((idea) => (
            <article
              key={idea.id}
              id={`idea-${idea.id}`}
              className="scroll-mt-24 rounded-lg border border-zinc-800 bg-black p-4 transition"
            >
              {editingIdeaId === idea.id ? (
                <div className="space-y-3">
                  <input
                    type="text"
                    value={editingIdeaTitle}
                    onChange={(event) =>
                      onEditingTitleChange(
                        event.target.value
                      )
                    }
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-3 text-white outline-none focus:border-fuchsia-500"
                  />

                  <textarea
                    value={editingIdeaDescription}
                    onChange={(event) =>
                      onEditingDescriptionChange(
                        event.target.value
                      )
                    }
                    rows={5}
                    className="w-full resize-y rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-3 text-white outline-none focus:border-fuchsia-500"
                  />

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={() =>
                        onSaveIdea(idea.id)
                      }
                     className="w-full rounded-lg bg-fuchsia-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-fuchsia-400 sm:w-auto"
                    >
                      Save
                    </button>

                    <button
                      type="button"
                      onClick={
                        onCancelEditing
                      }
                      className="w-full rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 sm:w-auto"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="mb-2 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <h3 className="break-words font-medium">
                        {idea.title}
                      </h3>

                      <span className="mt-1 block text-xs uppercase text-zinc-500">
                        {idea.type}
                      </span>
                    </div>

                    <div className="flex shrink-0 gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          onStartEditing(
                            idea
                          )
                        }
                        className="text-xs text-zinc-400 transition hover:text-fuchsia-300"
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onDeleteIdea(
                            idea.id
                          )
                        }
                        className="text-xs text-red-500 hover:text-red-400"
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  <p className="whitespace-pre-wrap break-words text-sm leading-6 text-zinc-300">
                    {idea.description}
                  </p>

                  <div className="mt-4 flex flex-col gap-2 border-t border-zinc-900 pt-4 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-xs uppercase text-zinc-500">
                      Status
                    </span>

                    <select
                      value={idea.status}
                      onChange={(event) =>
                        onStatusChange(
                          idea.id,
                          event.target.value as
                            | "draft"
                            | "saved"
                            | "discarded"
                        )
                      }
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-300 outline-none focus:border-fuchsia-500 sm:w-auto"
                    >
                      {idea.status ===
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
                </>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}