// src/services/chat.service.ts

import { apiRequest } from "./api";

import type {
  ChatConversation,
  ChatInput,
  ChatResponse,
  PersistedChatMessage,
} from "@/types/chat";

export async function sendChatMessage(
  input: ChatInput
): Promise<ChatResponse> {
  return apiRequest<ChatResponse>(
    "/chat",
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
}

export async function getChatConversations(): Promise<
  ChatConversation[]
> {
  return apiRequest<ChatConversation[]>(
    "/chat/conversations",
    {
      method: "GET",
    }
  );
}

export async function getChatConversationMessages(
  conversationId: string
): Promise<PersistedChatMessage[]> {
  return apiRequest<PersistedChatMessage[]>(
    `/chat/conversations/${conversationId}/messages`,
    {
      method: "GET",
    }
  );
}