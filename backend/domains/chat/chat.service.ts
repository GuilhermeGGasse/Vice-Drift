import { runOrchestrator } from "../../orchestrate/orchestrator/orchestrator.service.js";

import {
  createChatConversation,
  createChatMessage,
  deleteChatConversation,
  findChatConversationById,
  findChatConversationsByUserId,
  findChatMessagesByConversationId,
  findRecentChatMessages,
  touchChatConversation,
  updateChatConversationTitle,
} from "./chat.repository.js";

import {
  maybeSummarizeChatConversation,
} from "./chat-summary.service.js";

import {
  getProjectById,
} from "../projects/project.service.js";

import {
  findSemanticCache,
  saveSemanticCache,
} from "../../services/ingestion/semantic-cache.js";

import type {
  ChatConversation,
  ChatHistoryMessage,
  ChatMessage,
  ChatRequest,
  ChatResponse,
  ChatSource,
} from "./chat.types.js";

const MAX_MESSAGE_LENGTH = 4000;

const MAX_HISTORY_MESSAGES = 12;

const MAX_HISTORY_MESSAGE_LENGTH = 4000;

const MAX_CHAT_TITLE_LENGTH = 120;

interface ChatServiceInput extends ChatRequest {
  userId: string;
}

export async function getChatConversations(
  userId: string
): Promise<ChatConversation[]> {
  return findChatConversationsByUserId(
    userId
  );
}

export async function getChatConversationMessages(
  conversationId: string,
  userId: string
): Promise<ChatMessage[]> {
  const conversation =
    await findChatConversationById(
      conversationId,
      userId
    );

  if (!conversation) {
    throw new Error(
      "Chat conversation not found."
    );
  }

  return findChatMessagesByConversationId(
    conversationId,
    userId
  );
}

function buildContextualInput(
  summary: string | null,
  history: ChatHistoryMessage[] | undefined
): string | undefined {
  const sections: string[] = [];

  if (summary?.trim()) {
    sections.push(
      [
        "Conversation summary:",
        summary.trim(),
      ].join("\n")
    );
  }

  if (history?.length) {
    const recentHistory = history.slice(
      -MAX_HISTORY_MESSAGES
    );

    const lines = recentHistory.map(
      (message) => {
        if (
          message.role !== "user" &&
          message.role !== "assistant"
        ) {
          throw new Error(
            "Invalid chat history role."
          );
        }

        if (
          typeof message.content !== "string" ||
          !message.content.trim()
        ) {
          throw new Error(
            "Chat history messages must contain content."
          );
        }

        if (
          message.content.length >
          MAX_HISTORY_MESSAGE_LENGTH
        ) {
          throw new Error(
            `Chat history message exceeds the maximum length of ${MAX_HISTORY_MESSAGE_LENGTH} characters.`
          );
        }

        const role =
          message.role === "user"
            ? "User"
            : "Assistant";

        return `${role}: ${message.content.trim()}`;
      }
    );

    sections.push(
      [
        "Recent conversation:",
        ...lines,
      ].join("\n")
    );
  }

  if (sections.length === 0) {
    return undefined;
  }

  return sections.join("\n\n");
}

export async function renameChatConversation(
  conversationId: string,
  userId: string,
  title: string
): Promise<ChatConversation> {
  const normalizedTitle = title.trim();

  if (!normalizedTitle) {
    throw new Error(
      "Chat title is required."
    );
  }

  if (
    normalizedTitle.length >
    MAX_CHAT_TITLE_LENGTH
  ) {
    throw new Error(
      `Chat title exceeds the maximum length of ${MAX_CHAT_TITLE_LENGTH} characters.`
    );
  }

  const conversation =
    await findChatConversationById(
      conversationId,
      userId
    );

  if (!conversation) {
    throw new Error(
      "Chat conversation not found."
    );
  }

  if (conversation.projectId !== null) {
    throw new Error(
      "Project chat conversations cannot be renamed."
    );
  }

  return updateChatConversationTitle(
    conversationId,
    userId,
    normalizedTitle
  );
}

export async function deleteFreeChatConversation(
  conversationId: string,
  userId: string
): Promise<void> {
  const conversation =
    await findChatConversationById(
      conversationId,
      userId
    );

  if (!conversation) {
    throw new Error(
      "Chat conversation not found."
    );
  }

  if (conversation.projectId !== null) {
    throw new Error(
      "Project chat conversations cannot be deleted."
    );
  }

  await deleteChatConversation(
    conversationId,
    userId
  );
}

export async function chatService(
  input: ChatServiceInput
): Promise<ChatResponse> {
  const message = input.message.trim();

  if (!message) {
    throw new Error("Message is required.");
  }

  if (message.length > MAX_MESSAGE_LENGTH) {
    throw new Error(
      `Message exceeds the maximum length of ${MAX_MESSAGE_LENGTH} characters.`
    );
  }

  let conversationId =
    input.conversationId;

  let conversationProjectId:
    | string
    | null = null;

  let conversationSummary:
    | string
    | null = null;

  let history: ChatHistoryMessage[] = [];

  if (conversationId) {
    let conversation =
      await findChatConversationById(
        conversationId,
        input.userId
      );

    if (!conversation) {
      throw new Error(
        "Chat conversation not found."
      );
    }

    conversationProjectId =
      conversation.projectId;

    if (
      input.projectId !== undefined &&
      input.projectId !==
        conversationProjectId
    ) {
      throw new Error(
        "Conversation project cannot be changed."
      );
    }

    try {
      conversation =
        await maybeSummarizeChatConversation(
          conversation
        );
    } catch {
      // Summarization is auxiliary.
    }

    conversationSummary =
      conversation.summary;

    const messages =
      await findRecentChatMessages(
        conversationId,
        MAX_HISTORY_MESSAGES
      );

    history = messages.map(
      (chatMessage) => ({
        role: chatMessage.role,
        content: chatMessage.content,
      })
    );
  } else if (input.projectId) {
    const project = await getProjectById(
      input.projectId,
      input.userId
    );

    if (!project) {
      throw new Error(
        "Project not found."
      );
    }

    conversationProjectId =
      project.id;
  }

  // Se for uma nova conversa/mensagem sem histórico complexo, verificamos o cache semântico
  let cachedAnswer: string | null = null;
  if (!conversationId && !input.projectId) {
    try {
      const cached = await findSemanticCache(message);
      if (cached) {
        cachedAnswer = cached.response;
        console.log(JSON.stringify({ event: "semantic_cache_hit", distance: cached.distance }));
      }
    } catch (cacheError) {
      // O cache é otimização e não deve derrubar o chat caso ocorra falha pontual
      console.error("Erro ao consultar cache semântico:", cacheError);
    }
  }

  let answer: string;
  let contextUsed: any[] = [];
  let modelUsed: string | undefined;

  if (cachedAnswer) {
    answer = cachedAnswer;
  } else {
    const contextualInput =
      buildContextualInput(
        conversationSummary,
        history
      );

    const result = await runOrchestrator({
      type: "chat",
      input: message,
      contextualInput,
      projectId:
        conversationProjectId ??
        undefined,
      useRag: true,
      topK: 5,
    });

    answer = result.output;
    contextUsed = result.contextUsed;
    modelUsed = result.metadata?.model;

    // Salva no cache se for uma consulta sem ID de conversa prévio
    if (!conversationId && !input.projectId) {
      try {
        await saveSemanticCache(message, answer);
      } catch (cacheError) {
        console.error("Erro ao salvar cache semântico:", cacheError);
      }
    }
  }

  if (!conversationId) {
    const conversation =
      await createChatConversation(
        input.userId,
        null,
        conversationProjectId
      );

    conversationId =
      conversation.id;
  }

  await createChatMessage(
    conversationId,
    "user",
    message
  );

  await createChatMessage(
    conversationId,
    "assistant",
    answer
  );

  await touchChatConversation(
    conversationId,
    input.userId
  );

  const sources: ChatSource[] =
    contextUsed.map((context) => {
      const metadata = context.metadata;

      return {
        id: context.id,

        source:
          typeof metadata.source ===
          "string"
            ? metadata.source
            : null,

        title:
          typeof metadata.title ===
          "string"
            ? metadata.title
            : null,

        url:
          typeof metadata.url ===
          "string"
            ? metadata.url
            : null,

        relevance:
          context.relevance,
      };
    });

  return {
    conversationId,

    projectId:
      conversationProjectId,

    answer,

    sources,

    metadata: {
      model: modelUsed,

      retrievedContexts:
        contextUsed.length,
    },
  };
}