import { Pool } from "pg";

import { env } from "../../src/config/env.js";

import type {
  ChatConversation,
  ChatMessage,
  ChatMessageRole,
} from "./chat.types.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

export async function createChatConversation(
  userId: string,
  title?: string | null,
  projectId?: string | null
): Promise<ChatConversation> {
  const result = await pool.query(
    `
      INSERT INTO chat_conversations (
        user_id,
        project_id,
        title
      )
      VALUES ($1, $2, $3)
      RETURNING
        id,
        user_id,
        project_id,
        title,
        summary,
        summarized_through_message_id,
        created_at,
        updated_at
    `,
    [
      userId,
      projectId ?? null,
      title ?? null,
    ]
  );

  return mapRowToConversation(
    result.rows[0]
  );
}

export async function findChatConversationById(
  id: string,
  userId: string
): Promise<ChatConversation | null> {
  const result = await pool.query(
    `
      SELECT
        id,
        user_id,
        project_id,
        title,
        summary,
        summarized_through_message_id,
        created_at,
        updated_at
      FROM chat_conversations
      WHERE id = $1
        AND user_id = $2
    `,
    [
      id,
      userId,
    ]
  );

  if (result.rows.length === 0) {
    return null;
  }

  return mapRowToConversation(
    result.rows[0]
  );
}

export async function createChatMessage(
  conversationId: string,
  role: ChatMessageRole,
  content: string
): Promise<ChatMessage> {
  const result = await pool.query(
    `
      INSERT INTO chat_messages (
        conversation_id,
        role,
        content
      )
      VALUES ($1, $2, $3)
      RETURNING
        id,
        conversation_id,
        role,
        content,
        created_at
    `,
    [
      conversationId,
      role,
      content,
    ]
  );

  return mapRowToMessage(
    result.rows[0]
  );
}

export async function findRecentChatMessages(
  conversationId: string,
  limit: number
): Promise<ChatMessage[]> {
  const result = await pool.query(
    `
      SELECT
        id,
        conversation_id,
        role,
        content,
        created_at
      FROM (
        SELECT
          id,
          conversation_id,
          role,
          content,
          created_at
        FROM chat_messages
        WHERE conversation_id = $1
        ORDER BY created_at DESC, id DESC
        LIMIT $2
      ) recent_messages
      ORDER BY created_at ASC, id ASC
    `,
    [
      conversationId,
      limit,
    ]
  );

  return result.rows.map(
    mapRowToMessage
  );
}

export async function findUnsummarizedChatMessages(
  conversationId: string,
  summarizedThroughMessageId:
    | string
    | null
): Promise<ChatMessage[]> {
  const result = await pool.query(
    `
      SELECT
        id,
        conversation_id,
        role,
        content,
        created_at
      FROM chat_messages
      WHERE conversation_id = $1
        AND (
          $2::bigint IS NULL
          OR id > $2::bigint
        )
      ORDER BY created_at ASC, id ASC
    `,
    [
      conversationId,
      summarizedThroughMessageId,
    ]
  );

  return result.rows.map(
    mapRowToMessage
  );
}

export async function updateChatConversationSummary(
  id: string,
  userId: string,
  summary: string,
  summarizedThroughMessageId: string
): Promise<ChatConversation> {
  const result = await pool.query(
    `
      UPDATE chat_conversations
      SET
        summary = $3,
        summarized_through_message_id = $4
      WHERE id = $1
        AND user_id = $2
      RETURNING
        id,
        user_id,
        project_id,
        title,
        summary,
        summarized_through_message_id,
        created_at,
        updated_at
    `,
    [
      id,
      userId,
      summary,
      summarizedThroughMessageId,
    ]
  );

  if (result.rowCount === 0) {
    throw new Error(
      "Chat conversation not found."
    );
  }

  return mapRowToConversation(
    result.rows[0]
  );
}

export async function touchChatConversation(
  id: string,
  userId: string
): Promise<void> {
  const result = await pool.query(
    `
      UPDATE chat_conversations
      SET updated_at = NOW()
      WHERE id = $1
        AND user_id = $2
    `,
    [
      id,
      userId,
    ]
  );

  if (result.rowCount === 0) {
    throw new Error(
      "Chat conversation not found."
    );
  }
}

export async function updateChatConversationTitle(
  id: string,
  userId: string,
  title: string
): Promise<ChatConversation> {
  const result = await pool.query(
    `
      UPDATE chat_conversations
      SET title = $3
      WHERE id = $1
        AND user_id = $2
      RETURNING
        id,
        user_id,
        project_id,
        title,
        summary,
        summarized_through_message_id,
        created_at,
        updated_at
    `,
    [
      id,
      userId,
      title,
    ]
  );

  if (result.rowCount === 0) {
    throw new Error(
      "Chat conversation not found."
    );
  }

  return mapRowToConversation(
    result.rows[0]
  );
}

export async function deleteChatConversation(
  id: string,
  userId: string
): Promise<void> {
  const result = await pool.query(
    `
      DELETE FROM chat_conversations
      WHERE id = $1
        AND user_id = $2
    `,
    [
      id,
      userId,
    ]
  );

  if (result.rowCount === 0) {
    throw new Error(
      "Chat conversation not found."
    );
  }
}

export async function findChatConversationsByUserId(
  userId: string
): Promise<ChatConversation[]> {
  const result = await pool.query(
    `
      SELECT
        id,
        user_id,
        project_id,
        title,
        summary,
        summarized_through_message_id,
        created_at,
        updated_at
      FROM chat_conversations
      WHERE user_id = $1
      ORDER BY updated_at DESC, id DESC
    `,
    [
      userId,
    ]
  );

  return result.rows.map(
    mapRowToConversation
  );
}

export async function findChatMessagesByConversationId(
  conversationId: string,
  userId: string
): Promise<ChatMessage[]> {
  const result = await pool.query(
    `
      SELECT
        cm.id,
        cm.conversation_id,
        cm.role,
        cm.content,
        cm.created_at
      FROM chat_messages cm
      INNER JOIN chat_conversations cc
        ON cc.id = cm.conversation_id
      WHERE cm.conversation_id = $1
        AND cc.user_id = $2
      ORDER BY cm.created_at ASC, cm.id ASC
    `,
    [
      conversationId,
      userId,
    ]
  );

  return result.rows.map(
    mapRowToMessage
  );
}

function mapRowToConversation(
  row: any
): ChatConversation {
  return {
    id: String(row.id),
    userId: String(row.user_id),

    projectId:
      row.project_id !== null
        ? String(row.project_id)
        : null,

    title: row.title,

    summary:
      row.summary !== null
        ? String(row.summary)
        : null,

    summarizedThroughMessageId:
      row.summarized_through_message_id !== null
        ? String(
            row.summarized_through_message_id
          )
        : null,

    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRowToMessage(
  row: any
): ChatMessage {
  return {
    id: String(row.id),

    conversationId: String(
      row.conversation_id
    ),

    role: row.role,
    content: row.content,
    createdAt: row.created_at,
  };
}