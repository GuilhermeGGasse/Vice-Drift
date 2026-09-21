"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";

import {
  createProject,
  deleteProject,
  getAllProjects,
} from "@/services/project.service";

import type { Project } from "@/types/project";

export default function ProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [name, setName] = useState("");

  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const [error, setError] = useState<string | null>(null);

  async function loadProjects() {
    try {
      setError(null);

      const data = await getAllProjects();

      setProjects(data);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to load projects."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProjects();
  }, []);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const normalizedName = name.trim();

    if (!normalizedName) {
      return;
    }

    try {
      setCreating(true);
      setError(null);

      const project = await createProject({
        name: normalizedName,
      });

      setProjects((current) => [
        project,
        ...current,
      ]);

      setName("");
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to create project."
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      setError(null);

      await deleteProject(id);

      setProjects((current) =>
        current.filter(
          (project) => project.id !== id
        )
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to delete project."
      );
    }
  }

  return (
    <main className="min-h-screen bg-black px-8 py-10 text-white">
      <div className="mx-auto max-w-5xl">
        <header className="mb-10">
          <h1 className="text-3xl font-semibold">
            Projects
          </h1>

          <p className="mt-2 text-sm text-zinc-400">
            Create and manage your content projects.
          </p>
        </header>

        <form
          onSubmit={handleSubmit}
          className="mb-10 flex gap-3"
        >
          <input
            type="text"
            value={name}
            onChange={(event) =>
              setName(event.target.value)
            }
            placeholder="Project name"
            className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-3 text-white outline-none transition focus:border-zinc-600"
          />

          <button
            type="submit"
            disabled={
              creating || !name.trim()
            }
            className="rounded-lg bg-white px-5 py-3 font-medium text-black transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {creating
              ? "Creating..."
              : "Create project"}
          </button>
        </form>

        {error && (
          <div className="mb-6 rounded-lg border border-red-900 bg-red-950/30 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {loading ? (
          <p className="text-zinc-400">
            Loading projects...
          </p>
        ) : projects.length === 0 ? (
          <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-8 text-center">
            <p className="text-zinc-400">
              No projects yet.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {projects.map((project) => (
              <div
                key={project.id}
                className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950 px-5 py-4"
              >
                <div>
                  <Link
                    href={`/projects/${project.id}`}
                    className="font-medium hover:underline"
                  >
                    {project.name}
                  </Link>

                  <p className="mt-1 text-xs text-zinc-500">
                    Project #{project.id}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleDelete(project.id)
                  }
                  className="rounded-md border border-zinc-700 px-3 py-2 text-sm text-zinc-300 transition hover:border-red-900 hover:text-red-400"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}