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
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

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

  async function handleDelete(id: string): Promise<boolean> {
    try {
      setError(null);

      await deleteProject(id);

      setProjects((current) =>
        current.filter(
          (project) => project.id !== id
        )
      );

      return true;
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to delete project."
      );

      return false;
    }
  }

  async function handleConfirmDelete() {
    if (!projectToDelete) {
      return;
    }

    try {
      setDeleting(true);

      const deleted = await handleDelete(projectToDelete.id);

      if (deleted) {
        setProjectToDelete(null);
      }
    } finally {
      setDeleting(false);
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
                    setProjectToDelete(project)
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

      {projectToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-project-title"
        >
          <div className="w-full max-w-md rounded-xl border border-zinc-800 bg-zinc-950 p-6">
            <h2
              id="delete-project-title"
              className="text-lg font-semibold text-white"
            >
              Delete project?
            </h2>

            <p className="mt-3 text-sm leading-6 text-zinc-400">
              Are you sure you want to delete{" "}
              <span className="font-medium text-zinc-200">
                {projectToDelete.name}
              </span>
              ?
            </p>

            <p className="mt-2 text-sm leading-6 text-zinc-500">
              This action cannot be undone.
            </p>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() =>
                  setProjectToDelete(null)
                }
                disabled={deleting}
                className="rounded-lg border border-zinc-800 px-4 py-2.5 text-sm font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="rounded-lg bg-red-900 px-4 py-2.5 text-sm font-medium text-red-100 transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {deleting
                  ? "Deleting..."
                  : "Delete project"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}