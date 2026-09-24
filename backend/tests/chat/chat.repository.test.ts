import "dotenv/config";

import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";

import {
  createUser,
  deleteUser,
} from "../../services/auth/user.repository.js";

import {
  createProject,
  deleteProject,
} from "../../domains/projects/project.repository.js";

import {
  createChatConversation,
  createChatMessage,
  deleteChatConversation,
  findChatConversationById,
  findChatConversationsByUserId,
  findChatMessagesByConversationId,
  findRecentChatMessages,
  findUnsummarizedChatMessages,
  touchChatConversation,
  updateChatConversationSummary,
  updateChatConversationTitle,
} from "../../domains/chat/chat.repository.js";

let userAId: string;
let userBId: string;

let projectAId: string;
let projectBId: string;

beforeAll(async () => {
  const uniqueSuffix = Date.now();

  const userA = await createUser({
    email:
      `chat-repository-a-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Chat Repository Test A",
  });

  const userB = await createUser({
    email:
      `chat-repository-b-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Chat Repository Test B",
  });

  userAId = userA.id;
  userBId = userB.id;

  const projectA = await createProject({
    userId: userAId,
    name: "Chat Repository Project A",
  });

  const projectB = await createProject({
    userId: userBId,
    name: "Chat Repository Project B",
  });

  projectAId = projectA.id;
  projectBId = projectB.id;
});

afterAll(async () => {
  if (projectAId) {
    await deleteProject(
      projectAId,
      userAId
    );
  }

  if (projectBId) {
    await deleteProject(
      projectBId,
      userBId
    );
  }

  if (userAId) {
    await deleteUser(userAId);
  }

  if (userBId) {
    await deleteUser(userBId);
  }
});

describe("chat.repository", () => {
  it("creates and retrieves an owned general conversation", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    expect(conversation.userId).toBe(
      userAId
    );

    expect(
      conversation.projectId
    ).toBeNull();

    expect(
      conversation.summary
    ).toBeNull();

    expect(
      conversation
        .summarizedThroughMessageId
    ).toBeNull();

    const found =
      await findChatConversationById(
        conversation.id,
        userAId
      );

    expect(found).not.toBeNull();

    expect(found?.id).toBe(
      conversation.id
    );

    expect(found?.userId).toBe(
      userAId
    );

    expect(
      found?.projectId
    ).toBeNull();

    expect(
      found?.summary
    ).toBeNull();

    expect(
      found?.summarizedThroughMessageId
    ).toBeNull();
  });

  it("creates and retrieves a conversation linked to a project", async () => {
    const conversation =
      await createChatConversation(
        userAId,
        null,
        projectAId
      );

    expect(conversation.userId).toBe(
      userAId
    );

    expect(
      conversation.projectId
    ).toBe(projectAId);

    expect(
      conversation.summary
    ).toBeNull();

    expect(
      conversation
        .summarizedThroughMessageId
    ).toBeNull();

    const found =
      await findChatConversationById(
        conversation.id,
        userAId
      );

    expect(found).not.toBeNull();

    expect(
      found?.projectId
    ).toBe(projectAId);
  });

  it("does not expose a conversation to another user", async () => {
    const conversation =
      await createChatConversation(
        userAId,
        null,
        projectAId
      );

    const found =
      await findChatConversationById(
        conversation.id,
        userBId
      );

    expect(found).toBeNull();
  });

  it("creates and retrieves messages in chronological order", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    const first =
      await createChatMessage(
        conversation.id,
        "user",
        "First message"
      );

    const second =
      await createChatMessage(
        conversation.id,
        "assistant",
        "Second message"
      );

    const messages =
      await findChatMessagesByConversationId(
        conversation.id,
        userAId
      );

    expect(messages).toHaveLength(2);

    expect(messages[0]).toMatchObject({
      id: first.id,
      conversationId:
        conversation.id,
      role: "user",
      content: "First message",
    });

    expect(messages[1]).toMatchObject({
      id: second.id,
      conversationId:
        conversation.id,
      role: "assistant",
      content: "Second message",
    });
  });

  it("does not expose conversation messages to another user", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    await createChatMessage(
      conversation.id,
      "user",
      "Private message"
    );

    const messages =
      await findChatMessagesByConversationId(
        conversation.id,
        userBId
      );

    expect(messages).toEqual([]);
  });

  it("returns only the most recent messages while preserving chronological order", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    for (
      let index = 1;
      index <= 5;
      index++
    ) {
      await createChatMessage(
        conversation.id,
        index % 2 === 0
          ? "assistant"
          : "user",
        `Message ${index}`
      );
    }

    const messages =
      await findRecentChatMessages(
        conversation.id,
        3
      );

    expect(messages).toHaveLength(3);

    expect(
      messages.map(
        (message) => message.content
      )
    ).toEqual([
      "Message 3",
      "Message 4",
      "Message 5",
    ]);
  });

  it("returns all messages as unsummarized when there is no summary marker", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    await createChatMessage(
      conversation.id,
      "user",
      "Unsummarized 1"
    );

    await createChatMessage(
      conversation.id,
      "assistant",
      "Unsummarized 2"
    );

    await createChatMessage(
      conversation.id,
      "user",
      "Unsummarized 3"
    );

    const messages =
      await findUnsummarizedChatMessages(
        conversation.id,
        null
      );

    expect(messages).toHaveLength(3);

    expect(
      messages.map(
        (message) => message.content
      )
    ).toEqual([
      "Unsummarized 1",
      "Unsummarized 2",
      "Unsummarized 3",
    ]);
  });

  it("returns only messages after the summarized-through marker", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    const first =
      await createChatMessage(
        conversation.id,
        "user",
        "Already summarized 1"
      );

    const second =
      await createChatMessage(
        conversation.id,
        "assistant",
        "Already summarized 2"
      );

    const third =
      await createChatMessage(
        conversation.id,
        "user",
        "Still unsummarized 1"
      );

    const fourth =
      await createChatMessage(
        conversation.id,
        "assistant",
        "Still unsummarized 2"
      );

    await updateChatConversationSummary(
      conversation.id,
      userAId,
      "Summary of the first two messages.",
      second.id
    );

    const messages =
      await findUnsummarizedChatMessages(
        conversation.id,
        second.id
      );

    expect(messages).toHaveLength(2);

    expect(
      messages.map(
        (message) => message.id
      )
    ).toEqual([
      third.id,
      fourth.id,
    ]);

    expect(
      messages.map(
        (message) => message.content
      )
    ).toEqual([
      "Still unsummarized 1",
      "Still unsummarized 2",
    ]);

    expect(
      messages.some(
        (message) =>
          message.id === first.id
      )
    ).toBe(false);
  });

  it("updates and persists the conversation summary and marker", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    const first =
      await createChatMessage(
        conversation.id,
        "user",
        "Important old context"
      );

    const second =
      await createChatMessage(
        conversation.id,
        "assistant",
        "Important old response"
      );

    const summary =
      "The user provided important old context and the assistant responded.";

    const updated =
      await updateChatConversationSummary(
        conversation.id,
        userAId,
        summary,
        second.id
      );

    expect(updated.summary).toBe(
      summary
    );

    expect(
      updated
        .summarizedThroughMessageId
    ).toBe(second.id);

    const found =
      await findChatConversationById(
        conversation.id,
        userAId
      );

    expect(found).not.toBeNull();

    expect(found?.summary).toBe(
      summary
    );

    expect(
      found
        ?.summarizedThroughMessageId
    ).toBe(second.id);

    expect(
      found
        ?.summarizedThroughMessageId
    ).not.toBe(first.id);
  });

  it("does not allow another user to update the conversation summary", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    const message =
      await createChatMessage(
        conversation.id,
        "user",
        "Protected summary content"
      );

    await expect(
      updateChatConversationSummary(
        conversation.id,
        userBId,
        "Unauthorized summary",
        message.id
      )
    ).rejects.toThrow(
      "Chat conversation not found."
    );

    const found =
      await findChatConversationById(
        conversation.id,
        userAId
      );

    expect(
      found?.summary
    ).toBeNull();

    expect(
      found
        ?.summarizedThroughMessageId
    ).toBeNull();
  });

  it("lists only the user's conversations and preserves project and summary data", async () => {
    const generalConversation =
      await createChatConversation(
        userAId
      );

    const projectConversation =
      await createChatConversation(
        userAId,
        null,
        projectAId
      );

    const summaryMessage =
      await createChatMessage(
        projectConversation.id,
        "user",
        "Message represented by summary"
      );

    await updateChatConversationSummary(
      projectConversation.id,
      userAId,
      "Persisted project conversation summary.",
      summaryMessage.id
    );

    const otherUserConversation =
      await createChatConversation(
        userBId,
        null,
        projectBId
      );

    const conversations =
      await findChatConversationsByUserId(
        userAId
      );

    expect(
      conversations.some(
        (conversation) =>
          conversation.id ===
          generalConversation.id
      )
    ).toBe(true);

    expect(
      conversations.some(
        (conversation) =>
          conversation.id ===
          projectConversation.id
      )
    ).toBe(true);

    expect(
      conversations.some(
        (conversation) =>
          conversation.id ===
          otherUserConversation.id
      )
    ).toBe(false);

    const foundGeneral =
      conversations.find(
        (conversation) =>
          conversation.id ===
          generalConversation.id
      );

    const foundProject =
      conversations.find(
        (conversation) =>
          conversation.id ===
          projectConversation.id
      );

    expect(
      foundGeneral?.projectId
    ).toBeNull();

    expect(
      foundGeneral?.summary
    ).toBeNull();

    expect(
      foundProject?.projectId
    ).toBe(projectAId);

    expect(
      foundProject?.summary
    ).toBe(
      "Persisted project conversation summary."
    );

    expect(
      foundProject
        ?.summarizedThroughMessageId
    ).toBe(summaryMessage.id);
  });

  it("updates conversation updatedAt", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    const originalUpdatedAt =
      conversation.updatedAt.getTime();

    await new Promise((resolve) =>
      setTimeout(resolve, 10)
    );

    await touchChatConversation(
      conversation.id,
      userAId
    );

    const updated =
      await findChatConversationById(
        conversation.id,
        userAId
      );

    expect(updated).not.toBeNull();

    expect(
      updated!.updatedAt.getTime()
    ).toBeGreaterThan(
      originalUpdatedAt
    );
  });

  it("does not allow another user to touch the conversation", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    await expect(
      touchChatConversation(
        conversation.id,
        userBId
      )
    ).rejects.toThrow(
      "Chat conversation not found."
    );
  });

  it("keeps the conversation and sets projectId to null when its project is deleted", async () => {
    const temporaryProject =
      await createProject({
        userId: userAId,
        name: "Temporary Chat Project",
      });

    const conversation =
      await createChatConversation(
        userAId,
        null,
        temporaryProject.id
      );

    expect(
      conversation.projectId
    ).toBe(temporaryProject.id);

    await deleteProject(
      temporaryProject.id,
      userAId
    );

    const found =
      await findChatConversationById(
        conversation.id,
        userAId
      );

    expect(found).not.toBeNull();

    expect(
      found?.projectId
    ).toBeNull();
  });
  it("updates the conversation title", async () => {
    const conversation =
      await createChatConversation(
        userAId,
        "Original title"
      );

    const originalUpdatedAt =
      conversation.updatedAt.getTime();

    const updated =
      await updateChatConversationTitle(
        conversation.id,
        userAId,
        "Renamed conversation"
      );

    expect(updated.id).toBe(
      conversation.id
    );

    expect(updated.title).toBe(
      "Renamed conversation"
    );

    expect(
      updated.updatedAt.getTime()
    ).toBe(originalUpdatedAt);

    const found =
      await findChatConversationById(
        conversation.id,
        userAId
      );

    expect(found?.title).toBe(
      "Renamed conversation"
    );
  });

  it("does not allow another user to update the conversation title", async () => {
    const conversation =
      await createChatConversation(
        userAId,
        "Protected title"
      );

    await expect(
      updateChatConversationTitle(
        conversation.id,
        userBId,
        "Unauthorized title"
      )
    ).rejects.toThrow(
      "Chat conversation not found."
    );

    const found =
      await findChatConversationById(
        conversation.id,
        userAId
      );

    expect(found?.title).toBe(
      "Protected title"
    );
  });

  it("deletes a conversation and its messages", async () => {
    const conversation =
      await createChatConversation(
        userAId,
        "Conversation to delete"
      );

    await createChatMessage(
      conversation.id,
      "user",
      "Message that should be deleted"
    );

    await createChatMessage(
      conversation.id,
      "assistant",
      "Response that should be deleted"
    );

    await deleteChatConversation(
      conversation.id,
      userAId
    );

    const found =
      await findChatConversationById(
        conversation.id,
        userAId
      );

    expect(found).toBeNull();

    const messages =
      await findChatMessagesByConversationId(
        conversation.id,
        userAId
      );

    expect(messages).toEqual([]);
  });

  it("does not allow another user to delete the conversation", async () => {
    const conversation =
      await createChatConversation(
        userAId,
        "Protected conversation"
      );

    await expect(
      deleteChatConversation(
        conversation.id,
        userBId
      )
    ).rejects.toThrow(
      "Chat conversation not found."
    );

    const found =
      await findChatConversationById(
        conversation.id,
        userAId
      );

    expect(found).not.toBeNull();
  });
});