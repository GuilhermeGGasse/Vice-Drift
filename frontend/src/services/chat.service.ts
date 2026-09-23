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

export async function renameChatConversation(
  conversationId: string,
  title: string
): Promise<ChatConversation> {
  return apiRequest<ChatConversation>(
    `/chat/conversations/${conversationId}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        title,
      }),
    }
  );
}

export async function deleteChatConversation(
  conversationId: string
): Promise<void> {
  return apiRequest<void>(
    `/chat/conversations/${conversationId}`,
    {
      method: "DELETE",
    }
  );
}