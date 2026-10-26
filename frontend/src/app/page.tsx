"use client";

import Link from "next/link";
import {
  type FormEvent,
  useEffect,
  useState,
} from "react";

import { useRouter } from "next/navigation";

import { getAllProjects } from "@/services/project.service";
import {
  createCheckoutSession,
  type CheckoutPlan,
} from "@/services/stripe.service";
import type { Project } from "@/types/project";

import { formatUpdatedAt } from "@/utils/date";

import { getRecentActivity } from "@/services/activity.service";

import type {
  RecentActivityResponse,
} from "@/types/activity";

interface ActivityItem {
  id: string;
  projectId: string;
  type: "research" | "idea" | "screenplay";
  label: string;
  updatedAt: string;
  href: string;
}

function normalizeRecentActivity(
  data: RecentActivityResponse
): ActivityItem[] {
  const items: ActivityItem[] = [];

  if (data.research) {
    items.push({
      id: data.research.id,
      projectId: data.research.projectId,
      type: "research",
      label: data.research.query,
      updatedAt: data.research.updatedAt,
      href:
        `/projects/${data.research.projectId}` +
        `?tab=research#research-${data.research.id}`,
    });
  }

  if (data.idea) {
    items.push({
      id: data.idea.id,
      projectId: data.idea.projectId,
      type: "idea",
      label: data.idea.title,
      updatedAt: data.idea.updatedAt,
      href:
        `/projects/${data.idea.projectId}` +
        `?tab=ideas#idea-${data.idea.id}`,
    });
  }

  if (data.screenplay) {
    items.push({
      id: data.screenplay.id,
      projectId: data.screenplay.projectId,
      type: "screenplay",
      label: data.screenplay.title,
      updatedAt: data.screenplay.updatedAt,
      href:
        `/projects/${data.screenplay.projectId}` +
        `?tab=screenplays#screenplay-${data.screenplay.id}`,
    });
  }

  return items.sort(
    (a, b) =>
      new Date(b.updatedAt).getTime() -
      new Date(a.updatedAt).getTime()
  );
}

export default function HomePage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [checkoutPlan, setCheckoutPlan] =
    useState<CheckoutPlan | null>(null);
  const [checkoutError, setCheckoutError] =
    useState<string | null>(null);

  const [activity, setActivity] =
    useState<ActivityItem[]>([]);

  const [activityLoading, setActivityLoading] =
    useState(true);

  const [activityError, setActivityError] =
    useState<string | null>(null);

  const router = useRouter();

  const [assistantPrompt, setAssistantPrompt] =
    useState("");

  async function handleChoosePlan(plan: CheckoutPlan) {
    try {
      setCheckoutPlan(plan);
      setCheckoutError(null);

      const session = await createCheckoutSession(plan);
      window.location.href = session.url;
    } catch (error) {
      setCheckoutError(
        error instanceof Error
          ? error.message
          : "Unable to start checkout. Please try again."
      );
      setCheckoutPlan(null);
    }
  }

  function handleAssistantSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const prompt = assistantPrompt.trim();

    if (!prompt) {
      return;
    }

    router.push(
      `/chat?prompt=${encodeURIComponent(prompt)}`
    );
  }

  useEffect(() => {
    async function loadProjects() {
      try {
        setError(null);
        setErrorCode(null);

        const data = await getAllProjects();

        setProjects(data);
      } catch (error) {
        const requestError = error as Error & { code?: string };
        setErrorCode(requestError.code ?? null);
        setError(
          error instanceof Error
            ? error.message
            : "Failed to load projects."
        );
      } finally {
        setLoading(false);
      }
    }

    loadProjects();
  }, []);

  useEffect(() => {
    async function loadRecentActivity() {
      try {
        setActivityError(null);

        const data =
          await getRecentActivity();

        setActivity(
          normalizeRecentActivity(data)
        );
      } catch (error) {
        setActivityError(
          error instanceof Error
            ? error.message
            : "Failed to load recent activity."
        );
      } finally {
        setActivityLoading(false);
      }
    }

    loadRecentActivity();
  }, []);

  const recentProjects = projects.slice(0, 4);

  return (
    <main className="px-8 py-10">
      <div className="mx-auto max-w-6xl">
        <header className="mb-10">
          <p className="text-sm text-zinc-500">
            Workspace
          </p>

          <h1 className="mt-2 text-3xl font-semibold">
            Home
          </h1>

          <p className="mt-2 text-sm text-zinc-400">
            Continue your GTA 6 content workflow.
          </p>
        </header>

        {error && (
          <div className="mb-8 rounded-lg border border-red-900 bg-red-950/30 px-4 py-3 text-sm text-red-300">
            <p>{error}</p>

            {errorCode === "SUBSCRIPTION_REQUIRED" && (
              <div className="mt-4">
                <p className="mb-3 text-sm text-zinc-300">
                  Choose a plan to continue using ViceDrift.
                </p>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => handleChoosePlan("starter")}
                    disabled={checkoutPlan !== null}
                    className="rounded-lg bg-fuchsia-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-fuchsia-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {checkoutPlan === "starter" ? "Redirecting..." : "Choose Starter"}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleChoosePlan("pro")}
                    disabled={checkoutPlan !== null}
                    className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-900 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {checkoutPlan === "pro" ? "Redirecting..." : "Choose Pro"}
                  </button>
                </div>

                {checkoutError && (
                  <p className="mt-3 text-sm text-red-300" role="alert">
                    {checkoutError}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <section className="mb-10">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-medium">
                Continue working
              </h2>

              <p className="mt-1 text-sm text-zinc-500">
                Your most recent projects.
              </p>
            </div>

            <Link
              href="/projects"
              className="text-sm text-zinc-400 transition hover:text-white"
            >
              View all
            </Link>
          </div>

          {loading ? (
            <p className="text-sm text-zinc-500">
              Loading projects...
            </p>
          ) : recentProjects.length === 0 ? (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-6">
              <p className="text-sm text-zinc-400">
                No projects yet.
              </p>

              <Link
                href="/projects"
                className="mt-4 inline-block text-sm font-medium text-white"
              >
                Create your first project
              </Link>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {recentProjects.map((project) => (
                <Link
                  key={project.id}
                  href={`/projects/${project.id}`}
                  className="rounded-xl border border-zinc-800 bg-zinc-950 p-5 transition hover:border-zinc-700"
                >
                  <h3 className="font-medium">
                    {project.name}
                  </h3>

                  <p className="mt-2 text-sm text-zinc-500">
                    {formatUpdatedAt(project.updatedAt)}
                  </p>

                  <p className="mt-3 text-sm text-zinc-400">
                    Continue project
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="mb-10">
          <div className="mb-4">
            <h2 className="text-lg font-medium">
              Ask ViceDrift
            </h2>

            <p className="mt-1 text-sm text-zinc-500">
              Explore a question, brainstorm freely, or start from scratch.
            </p>
          </div>

          <form
            onSubmit={handleAssistantSubmit}
            className="rounded-xl border border-zinc-800 bg-zinc-950 p-5"
          >
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={assistantPrompt}
                onChange={(event) =>
                  setAssistantPrompt(event.target.value)
                }
                placeholder="What do you want to work on?"
                className="flex-1 rounded-lg border border-zinc-800 bg-black px-4 py-3 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-fuchsia-500"
              />

              <button
                type="submit"
                disabled={!assistantPrompt.trim()}
                className="rounded-lg bg-fuchsia-500 px-5 py-3 text-sm font-medium text-white transition hover:bg-fuchsia-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Ask
              </button>
            </div>
          </form>
        </section>

        <section className="mb-10">
          <div className="mb-4">
            <h2 className="text-lg font-medium">
              Recent activity
            </h2>

            <p className="mt-1 text-sm text-zinc-500">
              Your latest work across ViceDrift.
            </p>
          </div>

          {activityLoading ? (
            <p className="text-sm text-zinc-500">
              Loading recent activity...
            </p>
          ) : activityError ? (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-5">
              <p className="text-sm text-zinc-500">
                Could not load recent activity.
              </p>
            </div>
          ) : activity.length === 0 ? (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-5">
              <p className="text-sm text-zinc-500">
                No recent activity yet.
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
              {activity.map((item, index) => (
                <Link
                  key={`${item.type}-${item.id}`}
                  href={item.href}
                  className={`group flex items-center justify-between gap-6 px-5 py-4 transition hover:bg-zinc-900/70 ${index !== activity.length - 1
                    ? "border-b border-zinc-800"
                    : ""
                    }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium uppercase tracking-wide text-zinc-600">
                      {item.type}
                    </p>

                    <p className="mt-1 truncate text-sm font-medium text-zinc-300 transition group-hover:text-white">
                      {item.label}
                    </p>
                  </div>

                  <p className="shrink-0 text-xs text-zinc-600">
                    {formatUpdatedAt(item.updatedAt)}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="mb-4">
            <h2 className="text-lg font-medium">
              Quick actions
            </h2>

            <p className="mt-1 text-sm text-zinc-500">
              Start or continue your workflow.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <Link
              href="/projects"
              className="rounded-xl border border-zinc-800 bg-zinc-950 p-5 transition hover:border-zinc-700"
            >
              <h3 className="font-medium">
                New project
              </h3>

              <p className="mt-2 text-sm text-zinc-500">
                Create a workspace for new content.
              </p>
            </Link>

            <Link
              href="/research"
              className="rounded-xl border border-zinc-800 bg-zinc-950 p-5 transition hover:border-zinc-700"
            >
              <h3 className="font-medium">
                Research
              </h3>

              <p className="mt-2 text-sm text-zinc-500">
                Explore the GTA 6 knowledge base.
              </p>
            </Link>

            <Link
              href="/ideas"
              className="rounded-xl border border-zinc-800 bg-zinc-950 p-5 transition hover:border-zinc-700"
            >
              <h3 className="font-medium">
                Ideas
              </h3>

              <p className="mt-2 text-sm text-zinc-500">
                Develop new content directions.
              </p>
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}