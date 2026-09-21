"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { getAllProjects } from "@/services/project.service";
import {
  deleteScreenplay,
  getScreenplaysByProjectId,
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

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const [successMessage, setSuccessMessage] =
    useState<string | null>(null);

  useEffect(() => {
    async function loadScreenplays() {
      try {
        setError(null);

        const projects = await getAllProjects();

        const results = await Promise.all(
          projects.map(async (project) => {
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
      <div className="mx-auto max-w-6xl">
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
                      <h2 className="font-medium">
                        {screenplay.title}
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
      </div>
    </main>
  );
}