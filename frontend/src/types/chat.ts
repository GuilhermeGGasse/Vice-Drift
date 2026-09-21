export type ChatMessageRole =
  | "user"
  | "assistant";

export interface ChatInput {
  message: string;
  conversationId?: string;
  projectId?: string;
}

export interface ChatConversation {
  id: string;
  userId: string;
  projectId: string | null;
  title: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PersistedChatMessage {
  id: string;
  conversationId: string;
  role: ChatMessageRole;
  content: string;
  createdAt: string;
}

export interface ChatSource {
  id: string;
  source: string | null;
  title: string | null;
  url: string | null;
  relevance: number;
}

export interface ChatResponse {
  conversationId: string;
  projectId: string | null;

  answer: string;
  sources: ChatSource[];

  metadata: {
    model?: string;
    retrievedContexts: number;
  };
}