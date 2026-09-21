import { generateText } from "../../orchestrate/generation/generation.service.js";

import {
  findUnsummarizedChatMessages,
  updateChatConversationSummary,
} from "./chat.repository.js";

import type {
  ChatConversation,
  ChatMessage,
} from "./chat.types.js";

const SUMMARY_TRIGGER_MESSAGES = 24;

const RECENT_MESSAGES_TO_KEEP = 12;

function formatMessagesForSummary(
  messages: ChatMessage[]
): string {
  return messages
    .map((message) => {
      const role =
        message.role === "user"
          ? "User"
          : "Assistant";

      return `${role}: ${message.content}`;
    })
    .join("\n");
}

function buildSummarySystemPrompt(): string {
  return `
You maintain a compact memory summary of a conversation.

Your task is to update the existing summary using the new conversation segment.

Preserve information that may matter in future turns, including:
- factual information established in the conversation;
- user decisions and choices;
- goals and intentions;
- constraints and requirements;
- preferences relevant to the task;
- work already completed;
- unresolved questions or pending work;
- important references needed to understand later messages.

Rules:
- Do not invent information.
- Do not add outside knowledge.
- Do not include information that is not supported by the supplied conversation.
- Prefer concrete information over conversational filler.
- Remove redundant details.
- Keep the result concise.
- The returned text must be a standalone updated summary.
- Do not explain the summarization process.
`.trim();
}

function buildSummaryUserPrompt(
  existingSummary: string | null,
  messages: ChatMessage[]
): string {
  const previousSummary =
    existingSummary?.trim() ||
    "No previous summary exists.";

  const conversationSegment =
    formatMessagesForSummary(messages);

  return `
Existing summary:

${previousSummary}

New conversation segment to incorporate:

${conversationSegment}

Produce the updated conversation summary.
`.trim();
}

export async function maybeSummarizeChatConversation(
  conversation: ChatConversation
): Promise<ChatConversation> {
  const unsummarizedMessages =
    await findUnsummarizedChatMessages(
      conversation.id,
      conversation.summarizedThroughMessageId
    );

  if (
    unsummarizedMessages.length <
    SUMMARY_TRIGGER_MESSAGES
  ) {
    return conversation;
  }

  const messagesToSummarize =
    unsummarizedMessages.slice(
      0,
      -RECENT_MESSAGES_TO_KEEP
    );

  if (messagesToSummarize.length === 0) {
    return conversation;
  }

  const lastSummarizedMessage =
    messagesToSummarize[
      messagesToSummarize.length - 1
    ];

  const generation =
    await generateText({
      systemPrompt:
        buildSummarySystemPrompt(),

      userPrompt:
        buildSummaryUserPrompt(
          conversation.summary,
          messagesToSummarize
        ),
    });

  const summary = generation.text.trim();

  if (!summary) {
    throw new Error(
      "Generated chat summary is empty."
    );
  }

  return updateChatConversationSummary(
    conversation.id,
    conversation.userId,
    summary,
    lastSummarizedMessage.id
  );
}