"use client";

import { useState } from "react";

import { updateProject } from "@/services/project.service";

import type { Project } from "@/types/project";

interface ProjectHeaderProps {
  projectId: string;
  projectName: string;

  onProjectUpdated: (
    project: Project
  ) => void;
}

export default function ProjectHeader({
  projectId,
  projectName,
  onProjectUpdated,
}: ProjectHeaderProps) {
  const [editing, setEditing] =
    useState(false);

  const [name, setName] =
    useState(projectName);

  const [saving, setSaving] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  function startEditing() {
    setName(projectName);
    setError(null);
    setEditing(true);
  }

  function cancelEditing() {
    setName(projectName);
    setError(null);
    setEditing(false);
  }

  async function handleSave() {
    const trimmedName = name.trim();

    if (!trimmedName) {
      setError(
        "Project name is required."
      );
      return;
    }

    try {
      setSaving(true);
      setError(null);

      const updated =
        await updateProject(
          projectId,
          {
            name: trimmedName,
          }
        );

      onProjectUpdated(updated);

      setEditing(false);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to rename project."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <header className="mb-8">
      <p className="mb-2 text-xs text-zinc-500 sm:text-sm">
        Project #{projectId}
      </p>

      {editing ? (
        <div className="max-w-xl">
          <input
            type="text"
            value={name}
            onChange={(event) =>
              setName(
                event.target.value
              )
            }
            disabled={saving}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-3 text-xl font-semibold text-white outline-none transition focus:border-fuchsia-500 disabled:opacity-60"
          />

          {error && (
            <p className="mt-2 text-sm text-red-400">
              {error}
            </p>
          )}

          <div className="mt-3 flex gap-3">
            <button
              type="button"
              onClick={handleSave}
              disabled={
                saving ||
                !name.trim()
              }
              className="rounded-lg bg-fuchsia-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-fuchsia-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving
                ? "Saving..."
                : "Save"}
            </button>

            <button
              type="button"
              onClick={cancelEditing}
              disabled={saving}
              className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 transition hover:border-zinc-500 hover:text-white disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <h1 className="break-words text-2xl font-semibold tracking-tight sm:text-3xl">
            {projectName}
          </h1>

          <button
            type="button"
            onClick={startEditing}
            className="text-xs text-zinc-500 transition hover:text-fuchsia-300"
          >
            Rename
          </button>
        </div>
      )}
    </header>
  );
}