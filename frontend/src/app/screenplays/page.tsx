"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { getAllProjects } from "@/services/project.service";
import {
  deleteScreenplay,
  getScreenplaysByProjectId,
  createScreenplay,
} from "@/services/screenplay.service";

import type { Project } from "@/types/project";
import type { Screenplay } from "@/types/screenplay";

interface ScreenplayWithProject {
  screenplay: Screenplay;
  project: Project;
}

export default function ScreenplaysPage() {
  const [items, setItems] =
    useState<ScreenplayWithProject[]>([]);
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
  const [newContent, setNewContent] =
    useState("");
  const [isSubmitting, setIsSubmitting] =
    useState(false);

  useEffect(() => {
    async function loadScreenplays() {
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
            const screenplays =
              await getScreenplaysByProjectId(
                project.id
              );

            return screenplays.map(
              (screenplay) => ({
                screenplay,
                project,
              })
            );
          })
        );

        const flattened = results
          .flat()
          .sort(
            (a, b) =>
              new Date(
                b.screenplay.createdAt
              ).getTime() -
              new Date(
                a.screenplay.createdAt
              ).getTime()
          );

        setItems(flattened);
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : "Failed to load screenplays."
        );
      } finally {
        setLoading(false);
      }
    }

    loadScreenplays();
  }, []);

  async function handleCreateScreenplay(e: React.FormEvent) {
    e.preventDefault();
    const title = newTitle.trim();

    if (!title || !selectedProjectId) {
      setError("Project and screenplay title are required.");
      return;
    }

    try {
      setError(null);
      setSuccessMessage(null);
      setIsSubmitting(true);

      const createdScreenplay = await createScreenplay({
        projectId: selectedProjectId,
        title,
        content: newContent.trim(),
      });

      const targetProject = projects.find(
        (p) => p.id === selectedProjectId
      );

      if (targetProject) {
        setItems((current) => [
          { screenplay: createdScreenplay, project: targetProject },
          ...current,
        ]);
      }

      setNewTitle("");
      setNewContent("");
      setSuccessMessage("Screenplay created successfully.");
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to create screenplay."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDeleteScreenplay(
    id: string
  ) {
    const confirmed = window.confirm(
      "Delete this screenplay?"
    );

    if (!confirmed) {
      return;
    }

    try {
      setError(null);
      setSuccessMessage(null);

      await deleteScreenplay(id);

      setItems((current) =>
        current.filter(
          ({ screenplay }) =>
            screenplay.id !== id
        )
      );

      setSuccessMessage(
        "Screenplay deleted successfully."
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to delete screenplay."
      );
    }
  }

  return (
    <main className="px-8 py-10">
      <div className="mx-auto max-w-6xl space-y-10">
        <header className="mb-10">
          <h1 className="text-3xl font-semibold">
            Screenplays
          </h1>

          <p className="mt-2 text-sm text-zinc-400">
            Creator scripts across all your projects.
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
            New Screenplay
          </h2>
          <form onSubmit={handleCreateScreenplay} className="space-y-4">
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
                placeholder="Ex: Teaser script for GTA 6 leaks..."
                className="w-full rounded-lg border border-zinc-800 bg-black px-4 py-3 text-white outline-none focus:border-fuchsia-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-zinc-300 mb-2">
                Content / Script Body
              </label>
              <textarea
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder="Write your video script lines here..."
                rows={6}
                className="w-full resize-y rounded-lg border border-zinc-800 bg-black px-4 py-3 text-white outline-none focus:border-fuchsia-500"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting || projects.length === 0}
              className="rounded-lg bg-fuchsia-500 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-fuchsia-400 disabled:opacity-50"
            >
              {isSubmitting ? "Creating..." : "Generate Screenplay"}
            </button>
          </form>
        </section>

        {/* Listagem de Screenplays */}
        <section className="space-y-4">
          <h2 className="text-xl font-semibold">All Screenplays</h2>
          {loading ? (
            <p className="text-zinc-500">
              Loading screenplays...
            </p>
          ) : items.length === 0 ? (
            <p className="text-zinc-500">
              No screenplays yet.
            </p>
          ) : (
            <div className="space-y-4">
              {items.map(
                ({ screenplay, project }) => (
                  <article
                    key={screenplay.id}
                    className="rounded-xl border border-zinc-800 bg-zinc-950 p-5"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="font-medium">
                          {screenplay.title}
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
                          {screenplay.status}
                        </span>

                        <Link
                          href={`/screenplays/${screenplay.id}`}
                          className="text-xs text-zinc-400 transition hover:text-fuchsia-300"
                        >
                          Edit
                        </Link>

                        <button
                          type="button"
                          onClick={() =>
                            handleDeleteScreenplay(
                              screenplay.id
                            )
                          }
                          className="text-xs text-red-500 transition hover:text-red-400"
                        >
                          Delete
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 whitespace-pre-wrap text-sm leading-6 text-zinc-300">
                      {screenplay.content}
                    </div>
                  </article>
                )
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}