"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { getAllProjects } from "@/services/project.service";
import {
  deleteResearch,
  getResearchByProjectId,
} from "@/services/research.service";

import type { Project } from "@/types/project";
import type { Research } from "@/types/research";

interface ResearchWithProject {
  research: Research;
  project: Project;
}

export default function ResearchPage() {
  const [items, setItems] =
    useState<ResearchWithProject[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const [successMessage, setSuccessMessage] =
    useState<string | null>(null);

  useEffect(() => {
    async function loadResearch() {
      try {
        setError(null);

        const projects = await getAllProjects();

        const results = await Promise.all(
          projects.map(async (project) => {
            const research =
              await getResearchByProjectId(
                project.id
              );

            return research.map((item) => ({
              research: item,
              project,
            }));
          })
        );

        const flattened = results
          .flat()
          .sort(
            (a, b) =>
              new Date(
                b.research.createdAt
              ).getTime() -
              new Date(
                a.research.createdAt
              ).getTime()
          );

        setItems(flattened);
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : "Failed to load research."
        );
      } finally {
        setLoading(false);
      }
    }

    loadResearch();
  }, []);

  async function handleDeleteResearch(
    id: string
  ) {
    const confirmed = window.confirm(
      "Delete this research?"
    );

    if (!confirmed) {
      return;
    }

    try {
      setError(null);
      setSuccessMessage(null);

      await deleteResearch(id);

      setItems((current) =>
        current.filter(
          ({ research }) =>
            research.id !== id
        )
      );

      setSuccessMessage(
        "Research deleted successfully."
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to delete research."
      );
    }
  }

  return (
    <main className="px-8 py-10">
      <div className="mx-auto max-w-6xl">
        <header className="mb-10">
          <h1 className="text-3xl font-semibold">
            Research
          </h1>

          <p className="mt-2 text-sm text-zinc-400">
            Research across all your projects.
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

        {loading ? (
          <p className="text-zinc-500">
            Loading research...
          </p>
        ) : items.length === 0 ? (
          <p className="text-zinc-500">
            No research yet.
          </p>
        ) : (
          <div className="space-y-4">
            {items.map(
              ({ research, project }) => (
                <article
                  key={research.id}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 p-5"
                >
                  <div className="mb-3 flex items-start justify-between gap-4">
                    <div>
                      <h2 className="font-medium">
                        {research.query}
                      </h2>

                      <Link
                        href={`/projects/${project.id}`}
                        className="mt-1 inline-block text-xs text-zinc-500 hover:text-white"
                      >
                        {project.name}
                      </Link>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-xs uppercase text-zinc-500">
                        {research.status}
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          handleDeleteResearch(
                            research.id
                          )
                        }
                        className="text-xs text-red-500 transition hover:text-red-400"
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  {research.result && (
                    <p className="whitespace-pre-wrap text-sm leading-6 text-zinc-300">
                      {research.result}
                    </p>
                  )}
                </article>
              )
            )}
          </div>
        )}
      </div>
    </main>
  );
}