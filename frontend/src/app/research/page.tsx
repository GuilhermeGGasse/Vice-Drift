"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { getAllProjects } from "@/services/project.service";
import {
  deleteResearch,
  getResearchByProjectId,
  createResearch,
} from "@/services/research.service";

import type { Project } from "@/types/project";
import type { Research } from "@/types/research";

interface ResearchWithProject {
  research: Research;
  project: Project;
}

export default function ResearchPage() {
  const [items, setItems] = useState<ResearchWithProject[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Estados para o formulário alinhado ao padrão de projetos
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [researchQuery, setResearchQuery] = useState("");
  const [researchCreating, setResearchCreating] = useState(false);

  useEffect(() => {
    async function loadData() {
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
            const research = await getResearchByProjectId(project.id);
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
              new Date(b.research.createdAt).getTime() -
              new Date(a.research.createdAt).getTime()
          );

        setItems(flattened);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load research."
        );
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  async function handleResearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const query = researchQuery.trim();

    if (!query || !selectedProjectId) {
      setError("Project and research query are required.");
      return;
    }

    try {
      setError(null);
      setSuccessMessage(null);
      setResearchCreating(true);

      const newResearch = await createResearch({
        projectId: selectedProjectId,
        query,
      });

      const targetProject = projects.find((p) => p.id === selectedProjectId);

      if (targetProject) {
        setItems((current) => [
          { research: newResearch, project: targetProject },
          ...current,
        ]);
      }

      setResearchQuery("");
      setSuccessMessage("Research completed successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to create research."
      );
    } finally {
      setResearchCreating(false);
    }
  }

  async function handleDeleteResearch(id: string) {
    const confirmed = window.confirm("Delete this research?");
    if (!confirmed) return;

    try {
      setError(null);
      setSuccessMessage(null);

      await deleteResearch(id);

      setItems((current) =>
        current.filter(({ research }) => research.id !== id)
      );

      setSuccessMessage("Research deleted successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to delete research."
      );
    }
  }

  return (
    <main className="min-h-screen bg-black px-8 py-10 text-white">
      <div className="mx-auto max-w-6xl space-y-10">
        <header className="mb-10">
          <h1 className="text-3xl font-semibold">Researchs</h1>
          <p className="mt-2 text-sm text-zinc-400">
            Research across all your projects.
          </p>
        </header>

        {error && (
          <div className="mb-4 flex items-center justify-between gap-4 rounded-lg border border-red-900 bg-red-950/40 px-4 py-3 text-sm text-red-300">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-xs text-red-300 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        {successMessage && (
          <div className="mb-4 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-3 text-sm text-zinc-200">
            {successMessage}
          </div>
        )}

        {/* Formulário de Criação Direta Alinhado ao Padrão de Projetos */}
        <section className="rounded-xl border border-zinc-800 bg-zinc-950 p-6 space-y-4">
          <h2 className="text-xl font-semibold">New Research</h2>
          <form onSubmit={handleResearchSubmit} className="space-y-4">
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
                Research Query / Prompt
              </label>
              <input
                type="text"
                value={researchQuery}
                onChange={(e) => setResearchQuery(e.target.value)}
                placeholder="Ex: GTA 6 map size analysis..."
                className="w-full rounded-lg border border-zinc-800 bg-black px-4 py-3 text-white outline-none focus:border-fuchsia-500"
              />
            </div>

            <button
              type="submit"
              disabled={researchCreating || projects.length === 0}
              className="rounded-lg bg-fuchsia-500 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-fuchsia-400 disabled:opacity-50"
            >
              {researchCreating ? "Running Research..." : "Run Research"}
            </button>
          </form>
        </section>

        {/* Listagem Geral */}
        <section className="space-y-4">
          <h2 className="text-xl font-semibold">All Research</h2>
          {loading ? (
            <p className="text-zinc-500">Loading research...</p>
          ) : items.length === 0 ? (
            <p className="text-zinc-500">No research yet.</p>
          ) : (
            <div className="space-y-4">
              {items.map(({ research, project }) => (
                <article
                  key={research.id}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 p-5"
                >
                  <div className="mb-3 flex items-start justify-between gap-4">
                    <div>
                      <h3 className="font-medium">{research.query}</h3>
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
                        onClick={() => handleDeleteResearch(research.id)}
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
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}