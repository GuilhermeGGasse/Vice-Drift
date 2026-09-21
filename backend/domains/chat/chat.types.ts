export type ChatMessageRole =
  | "user"
  | "assistant";

export interface ChatHistoryMessage {
  role: ChatMessageRole;
  content: string;
}

export interface ChatConversation {
  id: string;
  userId: string;
  projectId: string | null;
  title: string | null;
  summary: string | null;
  summarizedThroughMessageId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: ChatMessageRole;
  content: string;
  createdAt: Date;
}

export interface ChatRequest {
  message: string;
  conversationId?: string;
  projectId?: string;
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