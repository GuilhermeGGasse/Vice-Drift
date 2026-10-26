"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { getAllProjects } from "@/services/project.service";
import {
  deleteIdea,
  getIdeasByProjectId,
  updateIdea,
  createIdea,
} from "@/services/idea.service";

import type { Project } from "@/types/project";
import type { Idea } from "@/types/idea";

interface IdeaWithProject {
  idea: Idea;
  project: Project;
}

export default function IdeasPage() {
  const [items, setItems] =
    useState<IdeaWithProject[]>([]);
  const [projects, setProjects] =
    useState<Project[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const [successMessage, setSuccessMessage] =
    useState<string | null>(null);

  // Estados para o formulário de criação direta
  const [selectedProjectId, setSelectedProjectId] =
    useState<string>("");
  const [newTitle, setNewTitle] =
    useState("");
  const [newDescription, setNewDescription] =
    useState("");
  const [isSubmitting, setIsSubmitting] =
    useState(false);

  const [editingIdeaId, setEditingIdeaId] =
    useState<string | null>(null);

  const [editingTitle, setEditingTitle] =
    useState("");

  const [editingDescription, setEditingDescription] =
    useState("");

  useEffect(() => {
    async function loadIdeas() {
      try {
        setError(null);
        setLoading(true);

        const fetchedProjects = await getAllProjects();
        setProjects(fetchedProjects);

        if (fetchedProjects.length > 0) {
          setSelectedProjectId(fetchedProjects[0].id);
        }

        const results = await Promise.all(
          fetchedProjects.map(async (project) => {
            const ideas =
              await getIdeasByProjectId(
                project.id
              );

            return ideas.map((idea) => ({
              idea,
              project,
            }));
          })
        );

        const flattened = results
          .flat()
          .sort(
            (a, b) =>
              new Date(
                b.idea.createdAt
              ).getTime() -
              new Date(
                a.idea.createdAt
              ).getTime()
          );

        setItems(flattened);
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : "Failed to load ideas."
        );
      } finally {
        setLoading(false);
      }
    }

    loadIdeas();
  }, []);

  async function handleCreateIdea(e: React.FormEvent) {
    e.preventDefault();
    const title = newTitle.trim();

    if (!title || !selectedProjectId) {
      setError("Project and idea title are required.");
      return;
    }

    try {
      setError(null);
      setSuccessMessage(null);
      setIsSubmitting(true);

      const createdIdea = await createIdea({
        projectId: selectedProjectId,
        title,
        description: newDescription.trim(),
      });

      const targetProject = projects.find(
        (p) => p.id === selectedProjectId
      );

      if (targetProject) {
        setItems((current) => [
          { idea: createdIdea, project: targetProject },
          ...current,
        ]);
      }

      setNewTitle("");
      setNewDescription("");
      setSuccessMessage("Idea created successfully.");
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to create idea."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function startEditingIdea(idea: Idea) {
    setEditingIdeaId(idea.id);
    setEditingTitle(idea.title);
    setEditingDescription(idea.description);
    setError(null);
    setSuccessMessage(null);
  }

  function cancelEditingIdea() {
    setEditingIdeaId(null);
    setEditingTitle("");
    setEditingDescription("");
  }

  async function handleSaveIdea(id: string) {
    const title = editingTitle.trim();

    if (!title) {
      setError("Idea title is required.");
      return;
    }

    try {
      setError(null);
      setSuccessMessage(null);

      const updated = await updateIdea(id, {
        title,
        description: editingDescription,
      });

      setItems((current) =>
        current.map((item) =>
          item.idea.id === id
            ? {
              ...item,
              idea: updated,
            }
            : item
        )
      );

      cancelEditingIdea();

      setSuccessMessage(
        "Idea saved successfully."
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to update idea."
      );
    }
  }

  async function handleDeleteIdea(id: string) {
    const confirmed = window.confirm(
      "Delete this idea?"
    );

    if (!confirmed) {
      return;
    }

    try {
      setError(null);
      setSuccessMessage(null);

      await deleteIdea(id);

      setItems((current) =>
        current.filter(
          ({ idea }) => idea.id !== id
        )
      );

      if (editingIdeaId === id) {
        cancelEditingIdea();
      }

      setSuccessMessage(
        "Idea deleted successfully."
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to delete idea."
      );
    }
  }

  return (
    <main className="px-8 py-10">
      <div className="mx-auto max-w-6xl space-y-10">
        <header className="mb-10">
          <h1 className="text-3xl font-semibold">
            Ideas
          </h1>

          <p className="mt-2 text-sm text-zinc-400">
            Content ideas across all your projects.
          </p>
        </header>

        {error && (
          <p className="mb-6 text-sm text-red-400">
            {error}
          </p>
        )}
        {successMessage && (
          <p className="mb-6 text-sm text-zinc-300">
            {successMessage}
          </p>
        )}

        {/* Formulário de Criação Direta */}
        <section className="rounded-xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
          <h2 className="text-xl font-semibold">
            New Idea
          </h2>
          <form onSubmit={handleCreateIdea} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-zinc-300 mb-2">
                Project
              </label>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-black px-4 py-3 text-white outline-none focus:border-fuchsia-500"
              >
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-zinc-300 mb-2">
                Title
              </label>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Ex: Top 10 Easter Eggs in GTA 6 trailer..."
                className="w-full rounded-lg border border-zinc-800 bg-black px-4 py-3 text-white outline-none focus:border-fuchsia-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-zinc-300 mb-2">
                Description
              </label>
              <textarea
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Details about the video concept..."
                rows={4}
                className="w-full resize-y rounded-lg border border-zinc-800 bg-black px-4 py-3 text-white outline-none focus:border-fuchsia-500"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting || projects.length === 0}
              className="rounded-lg bg-fuchsia-500 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-fuchsia-400 disabled:opacity-50"
            >
              {isSubmitting ? "Creating..." : "Generate Idea"}
            </button>
          </form>
        </section>

        {/* Listagem de Ideias */}
        <section className="space-y-4">
          <h2 className="text-xl font-semibold">All Ideas</h2>
          {loading ? (
            <p className="text-zinc-500">
              Loading ideas...
            </p>
          ) : items.length === 0 ? (
            <p className="text-zinc-500">
              No ideas yet.
            </p>
          ) : (
            <div className="space-y-4">
              {items.map(({ idea, project }) => (
                <article
                  key={idea.id}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 p-5"
                >
                  {editingIdeaId === idea.id ? (
                    <div className="space-y-3">
                      <input
                        type="text"
                        value={editingTitle}
                        onChange={(event) =>
                          setEditingTitle(
                            event.target.value
                          )
                        }
                        className="w-full rounded-lg border border-zinc-800 bg-black px-4 py-3 text-white outline-none focus:border-fuchsia-500"
                      />

                      <textarea
                        value={editingDescription}
                        onChange={(event) =>
                          setEditingDescription(
                            event.target.value
                          )
                        }
                        rows={6}
                        className="w-full resize-y rounded-lg border border-zinc-800 bg-black px-4 py-3 text-white outline-none focus:border-fuchsia-500"
                      />

                      <div className="flex gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            handleSaveIdea(idea.id)
                          }
                          className="rounded-lg bg-fuchsia-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-fuchsia-400"
                        >
                          Save
                        </button>

                        <button
                          type="button"
                          onClick={cancelEditingIdea}
                          className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 transition hover:border-zinc-500 hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <h3 className="font-medium">
                            {idea.title}
                          </h3>

                          <Link
                            href={`/projects/${project.id}`}
                            className="mt-1 inline-block text-xs text-zinc-500 hover:text-white"
                          >
                            {project.name}
                          </Link>
                        </div>

                        <div className="flex shrink-0 items-center gap-3">
                          <span className="text-xs uppercase text-zinc-500">
                            {idea.type}
                          </span>

                          <button
                            type="button"
                            onClick={() =>
                              startEditingIdea(idea)
                            }
                            className="text-xs text-zinc-400 transition hover:text-fuchsia-300"
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleDeleteIdea(idea.id)
                            }
                            className="text-xs text-red-500 transition hover:text-red-400"
                          >
                            Delete
                          </button>
                        </div>
                      </div>

                      <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-zinc-300">
                        {idea.description}
                      </p>

                      <p className="mt-3 text-xs uppercase text-zinc-600">
                        {idea.status}
                      </p>
                    </>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}