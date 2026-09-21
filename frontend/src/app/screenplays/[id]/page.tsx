"use client";

import {
    type FormEvent,
    useEffect,
    useState,
} from "react";

import Link from "next/link";
import { useParams } from "next/navigation";

import {
    getScreenplayById,
    updateScreenplay,
} from "@/services/screenplay.service";

import type {
    Screenplay,
    ScreenplayStatus,
} from "@/types/screenplay";

export default function ScreenplayEditorPage() {
    const params = useParams();

    const screenplayId = params.id as string;

    const [screenplay, setScreenplay] =
        useState<Screenplay | null>(null);

    const [title, setTitle] =
        useState("");

    const [content, setContent] =
        useState("");

    const [status, setStatus] =
        useState<ScreenplayStatus>("draft");

    const [loading, setLoading] =
        useState(true);

    const [saving, setSaving] =
        useState(false);

    const [error, setError] =
        useState<string | null>(null);

    const [successMessage, setSuccessMessage] =
        useState<string | null>(null);

    useEffect(() => {
        async function loadScreenplay() {
            try {
                setError(null);

                const data =
                    await getScreenplayById(
                        screenplayId
                    );

                setScreenplay(data);
                setTitle(data.title);
                setContent(data.content);
                setStatus(data.status);
            } catch (error) {
                setError(
                    error instanceof Error
                        ? error.message
                        : "Failed to load screenplay."
                );
            } finally {
                setLoading(false);
            }
        }

        if (screenplayId) {
            loadScreenplay();
        }
    }, [screenplayId]);

    useEffect(() => {
        if (!successMessage) {
            return;
        }

        const timeout =
            window.setTimeout(() => {
                setSuccessMessage(null);
            }, 3000);

        return () => {
            window.clearTimeout(timeout);
        };
    }, [successMessage]);

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        const trimmedTitle = title.trim();

        if (!trimmedTitle) {
            setError(
                "Screenplay title is required."
            );
            return;
        }

        try {
            setSaving(true);
            setError(null);
            setSuccessMessage(null);

            const updated =
                await updateScreenplay(
                    screenplayId,
                    {
                        title: trimmedTitle,
                        content,
                        status,
                    }
                );

            setScreenplay(updated);
            setTitle(updated.title);
            setContent(updated.content);
            setStatus(updated.status);

            setSuccessMessage(
                "Screenplay saved successfully."
            );
        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : "Failed to save screenplay."
            );
        } finally {
            setSaving(false);
        }
    }

    if (loading) {
        return (
            <main className="min-h-screen px-8 py-10">
                <div className="mx-auto max-w-5xl">
                    <p className="text-sm text-zinc-500">
                        Loading screenplay...
                    </p>
                </div>
            </main>
        );
    }

    if (!screenplay) {
        return (
            <main className="min-h-screen px-8 py-10">
                <div className="mx-auto max-w-5xl">
                    <p className="text-sm text-red-400">
                        {error ??
                            "Screenplay not found."}
                    </p>
                </div>
            </main>
        );
    }

    return (
        <main className="min-h-screen px-8 py-10">
            <div className="mx-auto max-w-5xl">
                <header className="mb-8">
                    <Link
                        href={`/projects/${screenplay.projectId}?tab=screenplays#screenplay-${screenplay.id}`}
                        className="text-sm text-zinc-500 transition hover:text-white"
                    >
                        ← Back to project
                    </Link>

                    <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                            <p className="text-sm text-zinc-500">
                                Screenplay
                            </p>

                            <h1 className="mt-2 text-3xl font-semibold">
                                Edit screenplay
                            </h1>

                            <p className="mt-2 text-sm text-zinc-400">
                                Refine the title, content and status.
                            </p>
                        </div>

                        <div className="text-xs text-zinc-600">
                            Updated{" "}
                            {new Date(
                                screenplay.updatedAt
                            ).toLocaleString()}
                        </div>
                    </div>
                </header>

                {error && (
                    <div className="mb-5 rounded-lg border border-red-900 bg-red-950/30 px-4 py-3 text-sm text-red-300">
                        {error}
                    </div>
                )}

                <form
                    onSubmit={handleSubmit}
                    className="space-y-6"
                >
                    <div>
                        <label
                            htmlFor="screenplay-title"
                            className="mb-2 block text-sm text-zinc-400"
                        >
                            Title
                        </label>

                        <input
                            id="screenplay-title"
                            type="text"
                            value={title}
                            onChange={(event) =>
                                setTitle(
                                    event.target.value
                                )
                            }
                            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3 text-white outline-none transition focus:border-fuchsia-500"
                        />
                    </div>

                    <div>
                        <label
                            htmlFor="screenplay-content"
                            className="mb-2 block text-sm text-zinc-400"
                        >
                            Content
                        </label>

                        <textarea
                            id="screenplay-content"
                            value={content}
                            onChange={(event) =>
                                setContent(
                                    event.target.value
                                )
                            }
                            rows={24}
                            className="min-h-[32rem] w-full resize-y rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-4 font-mono text-sm leading-7 text-zinc-200 outline-none transition focus:border-fuchsia-500"
                        />
                    </div>
                    <div className="flex flex-col gap-4 border-t border-zinc-800 pt-6 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <label
                                htmlFor="screenplay-status"
                                className="mr-3 text-sm text-zinc-500"
                            >
                                Status
                            </label>

                            <select
                                id="screenplay-status"
                                value={status}
                                onChange={(event) =>
                                    setStatus(
                                        event.target.value as ScreenplayStatus
                                    )
                                }
                                className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-300 outline-none focus:border-fuchsia-500"
                            >
                                {status === "generated" && (
                                    <option value="generated">
                                        Generated
                                    </option>
                                )}

                                <option value="draft">
                                    Draft
                                </option>

                                <option value="saved">
                                    Saved
                                </option>

                                <option value="discarded">
                                    Discarded
                                </option>
                            </select>
                        </div>

                        <div className="flex items-center gap-4">
                            {successMessage && (
                                <p className="text-sm text-zinc-400">
                                    {successMessage}
                                </p>
                            )}

                            <button
                                type="submit"
                                disabled={
                                    saving ||
                                    !title.trim()
                                }
                                className="rounded-lg bg-fuchsia-500 px-5 py-3 text-sm font-medium text-white transition hover:bg-fuchsia-400 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {saving
                                    ? "Saving..."
                                    : "Save changes"}
                            </button>
                        </div>
                    </div>
                </form>
            </div>
        </main>
    );
}