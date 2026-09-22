"use client";

import {
  type FormEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import { useSearchParams } from "next/navigation";

import {
  getChatConversationMessages,
  getChatConversations,
  sendChatMessage,
} from "@/services/chat.service";

import type {
  ChatConversation,
  ChatSource,
} from "@/types/chat";

import { getAllProjects } from "@/services/project.service";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: ChatSource[];
}

export default function ChatPage() {
  const searchParams = useSearchParams();

  const projectId =
    searchParams.get("projectId") ??
    undefined;

  const [
    activeProjectId,
    setActiveProjectId,
  ] = useState<string | null>(
    projectId ?? null
  );

  const initialPromptSentRef = useRef(false);

  const messagesEndRef =
    useRef<HTMLDivElement | null>(null);

  const [messages, setMessages] =
    useState<ChatMessage[]>([]);

  const [conversationId, setConversationId] =
    useState<string | undefined>(undefined);

  const [input, setInput] =
    useState("");

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const [conversations, setConversations] =
    useState<ChatConversation[]>([]);

  const [conversationsLoading, setConversationsLoading] =
    useState(false);

  const [projectNames, setProjectNames] =
    useState<Record<string, string>>({});

  useEffect(() => {
    const prompt =
      searchParams.get("prompt");

    if (!prompt) {
      return;
    }

    if (initialPromptSentRef.current) {
      return;
    }

    initialPromptSentRef.current = true;

    async function sendInitialPrompt(
      message: string
    ) {
      const userMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: message,
      };

      setMessages([userMessage]);
      setLoading(true);
      setError(null);

      try {
        const response =
          await sendChatMessage({
            message,
            ...(projectId
              ? { projectId }
              : {}),
          });

        setConversationId(
          response.conversationId
        );

        setActiveProjectId(
          response.projectId
        );

        const updatedConversations =
          await getChatConversations();

        setConversations(
          updatedConversations
        );

        const assistantMessage: ChatMessage = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: response.answer,
          sources: response.sources,
        };

        setMessages((current) => [
          ...current,
          assistantMessage,
        ]);
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : "Failed to get a response."
        );
      } finally {
        setLoading(false);
      }
    }

    sendInitialPrompt(prompt);
  }, [searchParams]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [messages, loading]);

  useEffect(() => {
    async function loadConversations() {
      setConversationsLoading(true);

      try {
        const result =
          await getChatConversations();

        setConversations(result);
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : "Failed to load conversations."
        );
      } finally {
        setConversationsLoading(false);
      }
    }

    loadConversations();
  }, []);

  useEffect(() => {
    async function loadProjectNames() {
      try {
        const projects =
          await getAllProjects();

        const names = Object.fromEntries(
          projects.map((project) => [
            project.id,
            project.name,
          ])
        );

        setProjectNames(names);
      } catch {
        // Não bloqueia o chat.
        // Se falhar, usamos o ID como fallback.
      }
    }

    loadProjectNames();
  }, []);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const prompt = input.trim();

    if (!prompt || loading) {
      return;
    }

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: prompt,
    };

    setMessages((current) => [
      ...current,
      userMessage,
    ]);

    setInput("");
    setLoading(true);
    setError(null);

    try {
      const response =
        await sendChatMessage({
          message: prompt,

          ...(conversationId
            ? { conversationId }
            : projectId
              ? { projectId }
              : {}),
        });

      setConversationId(
        response.conversationId
      );

      setConversationId(
        response.conversationId
      );

      const updatedConversations =
        await getChatConversations();

      setConversations(
        updatedConversations
      );

      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: response.answer,
        sources: response.sources,
      };

      setMessages((current) => [
        ...current,
        assistantMessage,
      ]);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to get a response."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleConversationSelect(
    selectedConversationId: string
  ) {
    if (loading) {
      return;
    }

    const selectedConversation =
      conversations.find(
        (conversation) =>
          conversation.id ===
          selectedConversationId
      );

    setLoading(true);
    setError(null);

    try {
      const persistedMessages =
        await getChatConversationMessages(
          selectedConversationId
        );

      const loadedMessages: ChatMessage[] =
        persistedMessages.map((message) => ({
          id: message.id,
          role: message.role,
          content: message.content,
        }));

      setConversationId(
        selectedConversationId
      );

      setMessages(loadedMessages);

      setActiveProjectId(
        selectedConversation?.projectId ??
        null
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to load conversation."
      );
    } finally {
      setLoading(false);
    }
  }

  function handleNewConversation() {
    if (loading) {
      return;
    }

    setConversationId(undefined);
    setMessages([]);
    setInput("");
    setError(null);

    setActiveProjectId(
      projectId ?? null
    );
  }

  return (
    <main className="min-h-screen px-8 py-10">
      <div className="mx-auto flex min-h-[calc(100vh-8rem)] max-w-4xl flex-col">
        <header className="mb-8">
          <p className="text-sm text-zinc-500">
            ViceDrift
          </p>

          <h1 className="mt-2 text-3xl font-semibold">
            Chat
          </h1>

          <p className="mt-2 text-sm text-zinc-400">
            Explore GTA 6 topics, brainstorm freely,
            or work through something outside your
            project workflow.
          </p>
          {activeProjectId ? (
            <div className="mt-3 inline-flex rounded-full border border-fuchsia-500/40 bg-fuchsia-500/10 px-3 py-1 text-xs text-fuchsia-300">
              Project context ·{" "}
              {projectNames[activeProjectId] ??
                `Project ${activeProjectId}`}
            </div>
          ) : (
            <div className="mt-3 inline-flex rounded-full border border-zinc-800 px-3 py-1 text-xs text-zinc-500">
              General chat
            </div>
          )}
          {!conversationId && projectId && (
            <p className="mt-2 text-xs text-fuchsia-300">
              Project context enabled
            </p>
          )}
        </header>

        <div className="flex flex-1 gap-6">
          <aside className="w-56 shrink-0 border-r border-zinc-800 pr-4">
            <button
              type="button"
              onClick={handleNewConversation}
              disabled={loading}
              className="mb-4 w-full rounded-lg border border-zinc-800 px-3 py-2 text-left text-sm text-zinc-300 transition hover:border-fuchsia-500 hover:text-white disabled:opacity-50"
            >
              + New chat
            </button>

            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-600">
              Conversations
            </p>

            {conversationsLoading ? (
              <p className="text-xs text-zinc-600">
                Loading...
              </p>
            ) : conversations.length === 0 ? (
              <p className="text-xs text-zinc-600">
                No conversations yet.
              </p>
            ) : (
              <div className="space-y-1">
                {conversations.map((conversation) => (
                  <button
                    key={conversation.id}
                    type="button"
                    onClick={() =>
                      handleConversationSelect(
                        conversation.id
                      )
                    }
                    disabled={loading}
                    className={
                      conversation.id === conversationId
                        ? "w-full rounded-lg border border-fuchsia-500 bg-zinc-900 px-3 py-2 text-left text-sm text-white"
                        : "w-full rounded-lg border border-transparent px-3 py-2 text-left text-sm text-zinc-500 transition hover:bg-zinc-900 hover:text-zinc-300"
                    }
                  >
                    <span className="block truncate">
                      {conversation.title ||
                        `Conversation ${conversation.id}`}
                    </span>

                    <span className="mt-1 block truncate text-xs text-zinc-600">
                      {conversation.projectId
                        ? `Project chat · ${projectNames[
                        conversation.projectId
                        ] ??
                        `Project ${conversation.projectId}`
                        }`
                        : "General chat"}
                    </span>
                    <span className="mt-1 block text-xs text-zinc-700">
                      {new Date(
                        conversation.updatedAt
                      ).toLocaleString()}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </aside>

          <section className="flex min-w-0 flex-1 flex-col">
            <div className="flex-1 space-y-4">
              {messages.length === 0 &&
                !loading ? (
                <div className="flex h-full items-center justify-center">
                  <p className="text-sm text-zinc-600">
                    Start a conversation with ViceDrift.
                  </p>
                </div>
              ) : (
                messages.map((message) => (
                  <div
                    key={message.id}
                    className={
                      message.role === "user"
                        ? "flex justify-end"
                        : "flex justify-start"
                    }
                  >
                    <div
                      className={
                        message.role === "user"
                          ? "max-w-2xl rounded-xl bg-zinc-800 px-4 py-3 text-sm leading-6 text-zinc-200"
                          : "max-w-2xl rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3 text-sm leading-6 text-zinc-200"
                      }
                    >
                      <p className="whitespace-pre-wrap">
                        {message.content}
                      </p>

                      {message.role === "assistant" &&
                        message.sources &&
                        message.sources.length > 0 && (
                          <div className="mt-4 border-t border-zinc-800 pt-3">
                            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-600">
                              Sources
                            </p>

                            <div className="space-y-1">
                              {message.sources.map(
                                (source) => (
                                  <div
                                    key={source.id}
                                    className="text-xs text-zinc-500"
                                  >
                                    {source.url ? (
                                      <a
                                        href={source.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="transition hover:text-zinc-300"
                                      >
                                        {source.title ||
                                          source.source ||
                                          source.url}
                                      </a>
                                    ) : (
                                      <span>
                                        {source.title ||
                                          source.source ||
                                          "Source"}
                                      </span>
                                    )}
                                  </div>
                                )
                              )}
                            </div>
                          </div>
                        )}
                    </div>
                  </div>
                ))
              )}

              {loading && (
                <div className="flex justify-start">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3 text-sm text-zinc-500">
                    ViceDrift is thinking...
                  </div>
                </div>
              )}

              {error && (
                <div className="rounded-lg border border-red-900 bg-red-950/30 px-4 py-3 text-sm text-red-300">
                  {error}
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            <form
              onSubmit={handleSubmit}
              className="sticky bottom-0 mt-8 border-t border-zinc-800 bg-black pt-4"
            >
              <div className="flex gap-3">
                <textarea
                  value={input}
                  onChange={(event) =>
                    setInput(event.target.value)
                  }
                  onKeyDown={(event) => {
                    if (
                      event.key === "Enter" &&
                      !event.shiftKey
                    ) {
                      event.preventDefault();

                      if (
                        input.trim() &&
                        !loading
                      ) {
                        event.currentTarget.form?.requestSubmit();
                      }
                    }
                  }}
                  placeholder="Ask ViceDrift..."
                  rows={2}
                  disabled={loading}
                  className="flex-1 resize-none rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-3 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-fuchsia-500 disabled:opacity-60"
                />

                <button
                  type="submit"
                  disabled={
                    loading ||
                    !input.trim()
                  }
                  className="self-end rounded-lg bg-fuchsia-500 px-5 py-3 text-sm font-medium text-white transition hover:bg-fuchsia-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Send
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </main>
  );
}