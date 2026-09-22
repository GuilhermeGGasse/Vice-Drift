"use client";

//import { useParams } from "next/navigation";

import {
  useParams,
  useSearchParams,
} from "next/navigation";

import {
  type FormEvent,
  useEffect,
  useState,
} from "react";

import { getProjectById } from "@/services/project.service";

import {
  createResearch,
  getResearchByProjectId,
} from "@/services/research.service";

import {
  deleteIdea,
  generateIdea,
  getIdeasByProjectId,
  updateIdea,
} from "@/services/idea.service";

import {
  deleteScreenplay,
  generateScreenplay,
  getScreenplaysByProjectId,
  updateScreenplay,
} from "@/services/screenplay.service";

import type { Project } from "@/types/project";
import type { Research } from "@/types/research";

import type {
  Idea,
  IdeaStatus,
  IdeaType,
} from "@/types/idea";

import type { Screenplay } from "@/types/screenplay";

import ProjectHeader from "@/components/projects/ProjectHeader";
import ResearchSection from "@/components/projects/ResearchSection";
import IdeasSection from "@/components/projects/IdeasSection";
import ScreenplaysSection from "@/components/projects/ScreenplaysSection";

import Link from "next/link";

type WorkspaceTab =
  | "research"
  | "ideas"
  | "screenplays";

export default function ProjectPage() {
  //const params = useParams();
  const params = useParams();
  const searchParams = useSearchParams();

  const projectId = params.id as string;

  const [
    activeTab,
    setActiveTab,
  ] = useState<WorkspaceTab>("research");

  const [project, setProject] =
    useState<Project | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [
    criticalError,
    setCriticalError,
  ] = useState<string | null>(null);

  const [
    actionError,
    setActionError,
  ] = useState<string | null>(null);

  const [
    successMessage,
    setSuccessMessage,
  ] = useState<string | null>(null);

  // Research

  const [
    researchItems,
    setResearchItems,
  ] = useState<Research[]>([]);

  const [
    researchQuery,
    setResearchQuery,
  ] = useState("");

  const [
    researchLoading,
    setResearchLoading,
  ] = useState(true);

  const [
    researchCreating,
    setResearchCreating,
  ] = useState(false);

  // Ideas

  const [ideas, setIdeas] =
    useState<Idea[]>([]);

  const [
    ideaPrompt,
    setIdeaPrompt,
  ] = useState("");

  const [
    ideaType,
    setIdeaType,
  ] = useState<IdeaType>("other");

  const [
    ideasLoading,
    setIdeasLoading,
  ] = useState(true);

  const [
    ideaGenerating,
    setIdeaGenerating,
  ] = useState(false);

  const [
    selectedResearchId,
    setSelectedResearchId,
  ] = useState("");

  // Idea editing

  const [
    editingIdeaId,
    setEditingIdeaId,
  ] = useState<string | null>(null);

  const [
    editingIdeaTitle,
    setEditingIdeaTitle,
  ] = useState("");

  const [
    editingIdeaDescription,
    setEditingIdeaDescription,
  ] = useState("");

  // Screenplays

  const [
    screenplays,
    setScreenplays,
  ] = useState<Screenplay[]>([]);

  const [
    screenplayPrompt,
    setScreenplayPrompt,
  ] = useState("");

  const [
    screenplaysLoading,
    setScreenplaysLoading,
  ] = useState(true);

  const [
    screenplayGenerating,
    setScreenplayGenerating,
  ] = useState(false);

  const [
    selectedIdeaId,
    setSelectedIdeaId,
  ] = useState("");

  // Screenplay editing



  useEffect(() => {
    const tab = searchParams.get("tab");

    if (
      tab === "research" ||
      tab === "ideas" ||
      tab === "screenplays"
    ) {
      setActiveTab(tab);
    }
  }, [searchParams]);

  useEffect(() => {
    const hash = window.location.hash;

    if (!hash) {
      return;
    }

    const elementId = hash.slice(1);

    let highlightTimeout: number | undefined;

    const timeout = window.setTimeout(() => {
      const element =
        document.getElementById(elementId);

      if (!element) {
        return;
      }

      element.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });

      element.style.borderColor =
        "rgb(217 70 239)";

      highlightTimeout = window.setTimeout(() => {
        element.style.borderColor = "";
      }, 2000);
    }, 100);

    return () => {
      window.clearTimeout(timeout);

      if (highlightTimeout) {
        window.clearTimeout(highlightTimeout);
      }
    };
  }, [
    activeTab,
    researchItems,
    ideas,
    screenplays,
  ]);

  useEffect(() => {
    async function loadProject() {
      try {
        setCriticalError(null);

        const data =
          await getProjectById(
            projectId
          );

        setProject(data);
      } catch (error) {
        setCriticalError(
          error instanceof Error
            ? error.message
            : "Failed to load project."
        );
      } finally {
        setLoading(false);
      }
    }

    async function loadResearch() {
      try {
        const data =
          await getResearchByProjectId(
            projectId
          );

        setResearchItems(data);
      } catch (error) {
        setActionError(
          error instanceof Error
            ? error.message
            : "Failed to load research."
        );
      } finally {
        setResearchLoading(false);
      }
    }

    async function loadIdeas() {
      try {
        const data =
          await getIdeasByProjectId(
            projectId
          );

        setIdeas(data);
      } catch (error) {
        setActionError(
          error instanceof Error
            ? error.message
            : "Failed to load ideas."
        );
      } finally {
        setIdeasLoading(false);
      }
    }

    async function loadScreenplays() {
      try {
        const data =
          await getScreenplaysByProjectId(
            projectId
          );

        setScreenplays(data);
      } catch (error) {
        setActionError(
          error instanceof Error
            ? error.message
            : "Failed to load screenplays."
        );
      } finally {
        setScreenplaysLoading(false);
      }
    }

    if (projectId) {
      loadProject();
      loadResearch();
      loadIdeas();
      loadScreenplays();
    }
  }, [projectId]);

  useEffect(() => {
    if (!successMessage) {
      return;
    }

    const timeout = window.setTimeout(() => {
      setSuccessMessage(null);
    }, 3000);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [successMessage]);

  // Idea editing

  function startEditingIdea(
    idea: Idea
  ) {
    setEditingIdeaId(idea.id);
    setEditingIdeaTitle(idea.title);

    setEditingIdeaDescription(
      idea.description
    );
  }

  function cancelEditingIdea() {
    setEditingIdeaId(null);
    setEditingIdeaTitle("");
    setEditingIdeaDescription("");
  }

  async function changeIdeaStatus(
    id: string,
    status: "draft" | "saved" | "discarded"
  ) {
    try {
      setActionError(null);
      setSuccessMessage(null);

      const updated = await updateIdea(id, {
        status,
      });

      setIdeas((current) =>
        current.map((idea) =>
          idea.id === id
            ? updated
            : idea
        )
      );

      setSuccessMessage(
        `Idea marked as ${status}.`
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Failed to update idea status."
      );
    }
  }

  async function saveIdea(
    id: string
  ) {
    try {
      setActionError(null);
      setSuccessMessage(null);

      const updated =
        await updateIdea(id, {
          title: editingIdeaTitle,
          description:
            editingIdeaDescription,
          status: "saved",
        });

      setIdeas((current) =>
        current.map((idea) =>
          idea.id === id
            ? updated
            : idea
        )
      );

      setSuccessMessage(
        "Idea saved successfully."
      );

      cancelEditingIdea();
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Failed to update idea."
      );
    }
  }

  async function handleDeleteIdea(
    id: string
  ) {
    const confirmed =
      window.confirm(
        "Delete this idea?"
      );

    if (!confirmed) {
      return;
    }

    try {
      setActionError(null);
      setSuccessMessage(null);

      await deleteIdea(id);

      setIdeas((current) =>
        current.filter(
          (idea) => idea.id !== id
        )
      );

      setSuccessMessage(
        "Idea deleted successfully."
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Failed to delete idea."
      );
    }
  }

  // Research

  async function handleResearchSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const query =
      researchQuery.trim();

    if (!query) {
      return;
    }

    try {
      setResearchCreating(true);
      setActionError(null);
      setSuccessMessage(null);

      const research =
        await createResearch({
          projectId,
          query,
        });

      setResearchItems(
        (current) => [
          research,
          ...current,
        ]
      );

      setResearchQuery("");

      setSuccessMessage(
        "Research completed successfully."
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Failed to create research."
      );
    } finally {
      setResearchCreating(false);
    }
  }

  // Ideas

  async function handleIdeaSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const prompt =
      ideaPrompt.trim();

    if (!prompt) {
      return;
    }

    try {
      setIdeaGenerating(true);
      setActionError(null);
      setSuccessMessage(null);

      const idea =
        await generateIdea({
          projectId,
          researchId:
            selectedResearchId ||
            null,
          prompt,
          type: ideaType,
        });

      setIdeas((current) => [
        idea,
        ...current,
      ]);

      setIdeaPrompt("");

      setSuccessMessage(
        "Idea generated successfully."
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Failed to generate idea."
      );
    } finally {
      setIdeaGenerating(false);
    }
  }

  // Screenplay editing

  async function changeScreenplayStatus(
    id: string,
    status: "draft" | "saved" | "discarded"
  ) {
    try {
      setActionError(null);
      setSuccessMessage(null);

      const updated =
        await updateScreenplay(id, {
          status,
        });

      setScreenplays((current) =>
        current.map((screenplay) =>
          screenplay.id === id
            ? updated
            : screenplay
        )
      );

      setSuccessMessage(
        `Screenplay marked as ${status}.`
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Failed to update screenplay status."
      );
    }
  }

  async function handleDeleteScreenplay(
    id: string
  ) {
    const confirmed =
      window.confirm(
        "Delete this screenplay?"
      );

    if (!confirmed) {
      return;
    }

    try {
      setActionError(null);
      setSuccessMessage(null);

      await deleteScreenplay(id);

      setScreenplays((current) =>
        current.filter(
          (screenplay) =>
            screenplay.id !== id
        )
      );

      setSuccessMessage(
        "Screenplay deleted successfully."
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Failed to delete screenplay."
      );
    }
  }

  // Screenplays

  async function handleScreenplaySubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const prompt =
      screenplayPrompt.trim();

    if (!prompt) {
      return;
    }

    try {
      setScreenplayGenerating(true);
      setActionError(null);
      setSuccessMessage(null);

      const screenplay =
        await generateScreenplay({
          projectId,
          ideaId:
            selectedIdeaId || null,
          prompt,
        });

      setScreenplays((current) => [
        screenplay,
        ...current,
      ]);

      setScreenplayPrompt("");

      setSuccessMessage(
        "Screenplay generated successfully."
      );
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Failed to generate screenplay."
      );
    } finally {
      setScreenplayGenerating(false);
    }
  }

  // Loading / critical errors

  if (loading) {
    return (
      <main className="min-h-screen bg-black p-8 text-white">
        <p className="text-zinc-400">
          Loading project...
        </p>
      </main>
    );
  }

  if (criticalError || !project) {
    return (
      <main className="min-h-screen bg-black p-8 text-white">
        <p className="text-red-400">
          {criticalError ??
            "Project not found."}
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-black px-8 py-10 text-white">
      <div className="mx-auto max-w-6xl">
        <ProjectHeader
          projectId={project.id}
          projectName={project.name}
          onProjectUpdated={setProject}
        />

        <div className="mb-6 flex justify-end">
          <Link
            href={`/chat?projectId=${project.id}`}
            className="rounded-lg border border-zinc-800 px-4 py-2 text-sm text-zinc-300 transition hover:border-fuchsia-500 hover:text-white"
          >
            Ask ViceDrift
          </Link>
        </div>

        <nav className="mb-6 flex flex-wrap gap-2 border-b border-zinc-800">
          <button
            type="button"
            onClick={() =>
              setActiveTab("research")
            }
            className={`border-b-2 px-4 py-3 text-sm transition ${activeTab === "research"
              ? "border-fuchsia-500 text-fuchsia-300"
              : "border-transparent text-zinc-500 hover:text-zinc-300"
              }`}
          >
            Research
            <span className="ml-2 text-xs text-zinc-600">
              {researchItems.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              setActiveTab("ideas")
            }
            className={`border-b-2 px-4 py-3 text-sm transition ${activeTab === "ideas"
              ? "border-white text-white"
              : "border-transparent text-zinc-500 hover:text-zinc-300"
              }`}
          >
            Ideas
            <span className="ml-2 text-xs text-zinc-600">
              {ideas.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              setActiveTab("screenplays")
            }
            className={`border-b-2 px-4 py-3 text-sm transition ${activeTab === "screenplays"
              ? "border-white text-white"
              : "border-transparent text-zinc-500 hover:text-zinc-300"
              }`}
          >
            Screenplays
            <span className="ml-2 text-xs text-zinc-600">
              {screenplays.length}
            </span>
          </button>
        </nav>

        {actionError && (
          <div className="mb-4 flex items-center justify-between gap-4 rounded-lg border border-red-900 bg-red-950/40 px-4 py-3 text-sm text-red-300">
            <span>
              {actionError}
            </span>

            <button
              type="button"
              onClick={() =>
                setActionError(null)
              }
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

        <div className="grid gap-4 md:grid-cols-3">
          {activeTab === "research" && (
            <ResearchSection
              researchItems={
                researchItems
              }
              researchQuery={
                researchQuery
              }
              researchLoading={
                researchLoading
              }
              researchCreating={
                researchCreating
              }
              onResearchQueryChange={
                setResearchQuery
              }
              onSubmit={
                handleResearchSubmit
              }
            />
          )}

          {activeTab === "ideas" && (
            <IdeasSection
              ideas={ideas}
              researchItems={
                researchItems
              }
              ideaPrompt={ideaPrompt}
              ideaType={ideaType}
              selectedResearchId={
                selectedResearchId
              }
              ideasLoading={
                ideasLoading
              }
              ideaGenerating={
                ideaGenerating
              }
              editingIdeaId={
                editingIdeaId
              }
              editingIdeaTitle={
                editingIdeaTitle
              }
              editingIdeaDescription={
                editingIdeaDescription
              }
              onIdeaPromptChange={
                setIdeaPrompt
              }
              onIdeaTypeChange={
                setIdeaType
              }
              onSelectedResearchChange={
                setSelectedResearchId
              }
              onSubmit={
                handleIdeaSubmit
              }
              onStartEditing={
                startEditingIdea
              }
              onCancelEditing={
                cancelEditingIdea
              }
              onEditingTitleChange={
                setEditingIdeaTitle
              }
              onEditingDescriptionChange={
                setEditingIdeaDescription
              }
              onSaveIdea={
                saveIdea
              }
              onDeleteIdea={
                handleDeleteIdea
              }
              onStatusChange={
                changeIdeaStatus
              }
            />
          )}

          {activeTab === "screenplays" && (
            <ScreenplaysSection
              screenplays={
                screenplays
              }
              ideas={ideas}
              screenplayPrompt={
                screenplayPrompt
              }
              selectedIdeaId={
                selectedIdeaId
              }
              screenplaysLoading={
                screenplaysLoading
              }
              screenplayGenerating={
                screenplayGenerating
              }

              onScreenplayPromptChange={
                setScreenplayPrompt
              }
              onSelectedIdeaChange={
                setSelectedIdeaId
              }
              onDeleteScreenplay={
                handleDeleteScreenplay
              }
              onSubmit={
                handleScreenplaySubmit
              }
              onStatusChange={
                changeScreenplayStatus
              }
            />
          )}
        </div>
      </div>
    </main>
  );
}