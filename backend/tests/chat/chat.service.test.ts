import "dotenv/config";

import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const {
  runOrchestratorMock,
  generateTextMock,
} = vi.hoisted(() => ({
  runOrchestratorMock: vi.fn(),
  generateTextMock: vi.fn(),
}));

vi.mock(
  "../../orchestrate/orchestrator/orchestrator.service.js",
  () => ({
    runOrchestrator: runOrchestratorMock,
  })
);

vi.mock(
  "../../orchestrate/generation/generation.service.js",
  () => ({
    generateText: generateTextMock,
  })
);

import {
  chatService,
  deleteFreeChatConversation,
  getChatConversationMessages,
  getChatConversations,
  renameChatConversation,
} from "../../domains/chat/chat.service.js";

import {
  createChatConversation,
  createChatMessage,
  findChatConversationById,
  updateChatConversationSummary,
} from "../../domains/chat/chat.repository.js";

import {
  createUser,
  deleteUser,
} from "../../services/auth/user.repository.js";

import {
  createProject,
  deleteProject,
} from "../../domains/projects/project.repository.js";

let userAId: string;
let userBId: string;

let projectAId: string;
let projectA2Id: string;
let projectBId: string;

beforeAll(async () => {
  const uniqueSuffix = Date.now();

  const userA = await createUser({
    email:
      `chat-service-a-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Chat Service Test A",
  });

  const userB = await createUser({
    email:
      `chat-service-b-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Chat Service Test B",
  });

  userAId = userA.id;
  userBId = userB.id;

  const projectA = await createProject({
    userId: userAId,
    name: "Chat Service Project A",
  });

  const projectA2 = await createProject({
    userId: userAId,
    name: "Chat Service Project A2",
  });

  const projectB = await createProject({
    userId: userBId,
    name: "Chat Service Project B",
  });

  projectAId = projectA.id;
  projectA2Id = projectA2.id;
  projectBId = projectB.id;
});

beforeEach(() => {
  runOrchestratorMock.mockReset();
  generateTextMock.mockReset();

  runOrchestratorMock.mockResolvedValue({
    output: "Mocked assistant response.",
    contextUsed: [],
    metadata: {
      model: "test-model",
      ragUsed: true,
      retrievedContexts: 0,
    },
  });

  generateTextMock.mockResolvedValue({
    text: "Generated conversation summary.",
    model: "test-summary-model",
  });
});

afterAll(async () => {
  if (projectAId) {
    await deleteProject(
      projectAId,
      userAId
    );
  }

  if (projectA2Id) {
    await deleteProject(
      projectA2Id,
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

describe("chat.service", () => {
  it("creates a new general conversation and persists two messages", async () => {
    const result = await chatService({
      userId: userAId,
      message: "Tell me about GTA 6.",
    });

    expect(
      result.conversationId
    ).toBeTruthy();

    expect(
      result.projectId
    ).toBeNull();

    expect(result.answer).toBe(
      "Mocked assistant response."
    );

    expect(
      generateTextMock
    ).not.toHaveBeenCalled();

    expect(
      runOrchestratorMock
    ).toHaveBeenCalledWith({
      type: "chat",
      input: "Tell me about GTA 6.",
      contextualInput: undefined,
      projectId: undefined,
      useRag: true,
      topK: 5,
    });

    const conversation =
      await findChatConversationById(
        result.conversationId,
        userAId
      );

    expect(
      conversation
    ).not.toBeNull();

    expect(
      conversation?.projectId
    ).toBeNull();

    expect(
      conversation?.summary
    ).toBeNull();

    const messages =
      await getChatConversationMessages(
        result.conversationId,
        userAId
      );

    expect(messages).toHaveLength(2);

    expect(messages[0]).toMatchObject({
      role: "user",
      content: "Tell me about GTA 6.",
    });

    expect(messages[1]).toMatchObject({
      role: "assistant",
      content: "Mocked assistant response.",
    });
  });

  it("creates a new conversation linked to an owned project", async () => {
    const result = await chatService({
      userId: userAId,
      projectId: projectAId,
      message:
        "Tell me something relevant to this project.",
    });

    expect(result.projectId).toBe(
      projectAId
    );

    const conversation =
      await findChatConversationById(
        result.conversationId,
        userAId
      );

    expect(
      conversation
    ).not.toBeNull();

    expect(
      conversation?.projectId
    ).toBe(projectAId);

    expect(
      runOrchestratorMock
    ).toHaveBeenCalledWith({
      type: "chat",
      input:
        "Tell me something relevant to this project.",
      contextualInput: undefined,
      projectId: projectAId,
      useRag: true,
      topK: 5,
    });
  });

  it("rejects a nonexistent project when creating a conversation", async () => {
    await expect(
      chatService({
        userId: userAId,
        projectId: "999999999",
        message: "Start project chat.",
      })
    ).rejects.toThrow(
      "Project not found."
    );

    expect(
      runOrchestratorMock
    ).not.toHaveBeenCalled();

    expect(
      generateTextMock
    ).not.toHaveBeenCalled();
  });

  it("rejects a project owned by another user", async () => {
    await expect(
      chatService({
        userId: userAId,
        projectId: projectBId,
        message: "Try foreign project.",
      })
    ).rejects.toThrow(
      "Project not found."
    );

    expect(
      runOrchestratorMock
    ).not.toHaveBeenCalled();
  });

  it("reuses an existing general conversation and passes its history", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    await createChatMessage(
      conversation.id,
      "user",
      "Who is Lucia?"
    );

    await createChatMessage(
      conversation.id,
      "assistant",
      "Lucia is a GTA 6 character."
    );

    const result = await chatService({
      userId: userAId,
      conversationId:
        conversation.id,
      message: "And who is Jason?",
    });

    expect(
      result.conversationId
    ).toBe(conversation.id);

    expect(
      result.projectId
    ).toBeNull();

    expect(
      generateTextMock
    ).not.toHaveBeenCalled();

    expect(
      runOrchestratorMock
    ).toHaveBeenCalledWith({
      type: "chat",
      input: "And who is Jason?",
      contextualInput: [
        "Recent conversation:",
        "User: Who is Lucia?",
        "Assistant: Lucia is a GTA 6 character.",
      ].join("\n"),
      projectId: undefined,
      useRag: true,
      topK: 5,
    });
  });

  it("reuses the persisted projectId of an existing project conversation", async () => {
    const conversation =
      await createChatConversation(
        userAId,
        null,
        projectAId
      );

    await createChatMessage(
      conversation.id,
      "user",
      "Initial project question"
    );

    await createChatMessage(
      conversation.id,
      "assistant",
      "Initial project answer"
    );

    const result = await chatService({
      userId: userAId,
      conversationId:
        conversation.id,
      message:
        "Continue this project chat.",
    });

    expect(
      result.conversationId
    ).toBe(conversation.id);

    expect(
      result.projectId
    ).toBe(projectAId);

    expect(
      runOrchestratorMock
    ).toHaveBeenCalledWith({
      type: "chat",
      input:
        "Continue this project chat.",
      contextualInput: [
        "Recent conversation:",
        "User: Initial project question",
        "Assistant: Initial project answer",
      ].join("\n"),
      projectId: projectAId,
      useRag: true,
      topK: 5,
    });
  });

  it("allows an existing project conversation to receive the same projectId again", async () => {
    const conversation =
      await createChatConversation(
        userAId,
        null,
        projectAId
      );

    const result = await chatService({
      userId: userAId,
      conversationId:
        conversation.id,
      projectId: projectAId,
      message: "Continue.",
    });

    expect(
      result.projectId
    ).toBe(projectAId);

    expect(
      runOrchestratorMock
    ).toHaveBeenCalledWith({
      type: "chat",
      input: "Continue.",
      contextualInput: undefined,
      projectId: projectAId,
      useRag: true,
      topK: 5,
    });
  });

  it("rejects changing the project of an existing project conversation", async () => {
    const conversation =
      await createChatConversation(
        userAId,
        null,
        projectAId
      );

    await expect(
      chatService({
        userId: userAId,
        conversationId:
          conversation.id,
        projectId: projectA2Id,
        message:
          "Move this conversation.",
      })
    ).rejects.toThrow(
      "Conversation project cannot be changed."
    );

    expect(
      runOrchestratorMock
    ).not.toHaveBeenCalled();

    expect(
      generateTextMock
    ).not.toHaveBeenCalled();

    const persisted =
      await findChatConversationById(
        conversation.id,
        userAId
      );

    expect(
      persisted?.projectId
    ).toBe(projectAId);
  });

  it("rejects attaching a project to an existing general conversation", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    await expect(
      chatService({
        userId: userAId,
        conversationId:
          conversation.id,
        projectId: projectAId,
        message:
          "Attach this conversation to a project.",
      })
    ).rejects.toThrow(
      "Conversation project cannot be changed."
    );

    expect(
      runOrchestratorMock
    ).not.toHaveBeenCalled();

    const persisted =
      await findChatConversationById(
        conversation.id,
        userAId
      );

    expect(
      persisted?.projectId
    ).toBeNull();
  });

  it("uses only the 12 most recent messages as literal history below the summary trigger", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    for (
      let index = 1;
      index <= 14;
      index++
    ) {
      await createChatMessage(
        conversation.id,
        index % 2 === 0
          ? "assistant"
          : "user",
        `History message ${index}`
      );
    }

    await chatService({
      userId: userAId,
      conversationId:
        conversation.id,
      message: "Current message",
    });

    expect(
      generateTextMock
    ).not.toHaveBeenCalled();

    expect(
      runOrchestratorMock
    ).toHaveBeenCalledTimes(1);

    const orchestratorInput =
      runOrchestratorMock.mock.calls[0][0];

    expect(
      orchestratorInput.contextualInput
    ).toContain(
      "Recent conversation:"
    );

    expect(
      orchestratorInput.contextualInput
    ).not.toContain(
      "History message 1\n"
    );

    expect(
      orchestratorInput.contextualInput
    ).not.toContain(
      "History message 2\n"
    );

    expect(
      orchestratorInput.contextualInput
    ).toContain(
      "History message 3"
    );

    expect(
      orchestratorInput.contextualInput
    ).toContain(
      "History message 14"
    );
  });

  it("includes an existing persisted summary together with recent messages", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    const oldMessage =
      await createChatMessage(
        conversation.id,
        "user",
        "Old information"
      );

    await updateChatConversationSummary(
      conversation.id,
      userAId,
      "The user previously established an important decision.",
      oldMessage.id
    );

    await createChatMessage(
      conversation.id,
      "assistant",
      "Recent assistant message"
    );

    await createChatMessage(
      conversation.id,
      "user",
      "Recent user message"
    );

    await chatService({
      userId: userAId,
      conversationId:
        conversation.id,
      message: "Continue from there.",
    });

    expect(
      generateTextMock
    ).not.toHaveBeenCalled();

    expect(
      runOrchestratorMock
    ).toHaveBeenCalledWith({
      type: "chat",
      input: "Continue from there.",
      contextualInput: [
        "Conversation summary:",
        "The user previously established an important decision.",
        "",
        "Recent conversation:",
        "User: Old information",
        "Assistant: Recent assistant message",
        "User: Recent user message",
      ].join("\n"),
      projectId: undefined,
      useRag: true,
      topK: 5,
    });
  });

  it("summarizes old messages when the trigger is reached and sends the summary plus the 12 recent messages to the orchestrator", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    const createdMessages = [];

    for (
      let index = 1;
      index <= 24;
      index++
    ) {
      const created =
        await createChatMessage(
          conversation.id,
          index % 2 === 0
            ? "assistant"
            : "user",
          `Long conversation ${index}`
        );

      createdMessages.push(created);
    }

    generateTextMock.mockResolvedValueOnce({
      text:
        "Summary of the oldest conversation context.",
      model: "test-summary-model",
    });

    await chatService({
      userId: userAId,
      conversationId:
        conversation.id,
      message:
        "Continue after summarization.",
    });

    expect(
      generateTextMock
    ).toHaveBeenCalledTimes(1);

    const summaryRequest =
      generateTextMock.mock.calls[0][0];

    expect(
      summaryRequest.userPrompt
    ).toContain(
      "Long conversation 1"
    );

    expect(
      summaryRequest.userPrompt
    ).toContain(
      "Long conversation 12"
    );

    expect(
      summaryRequest.userPrompt
    ).not.toContain(
      "Long conversation 13"
    );

    expect(
      runOrchestratorMock
    ).toHaveBeenCalledTimes(1);

    const orchestratorInput =
      runOrchestratorMock.mock.calls[0][0];

    expect(
      orchestratorInput.contextualInput
    ).toContain(
      "Conversation summary:"
    );

    expect(
      orchestratorInput.contextualInput
    ).toContain(
      "Summary of the oldest conversation context."
    );

    expect(
      orchestratorInput.contextualInput
    ).toContain(
      "Recent conversation:"
    );

    expect(
      orchestratorInput.contextualInput
    ).not.toContain(
      "Long conversation 1\n"
    );

    expect(
      orchestratorInput.contextualInput
    ).not.toContain(
      "Long conversation 12\n"
    );

    expect(
      orchestratorInput.contextualInput
    ).toContain(
      "Long conversation 13"
    );

    expect(
      orchestratorInput.contextualInput
    ).toContain(
      "Long conversation 24"
    );

    const persisted =
      await findChatConversationById(
        conversation.id,
        userAId
      );

    expect(
      persisted?.summary
    ).toBe(
      "Summary of the oldest conversation context."
    );

    expect(
      persisted
        ?.summarizedThroughMessageId
    ).toBe(
      createdMessages[11].id
    );
  });

  it("continues the chat with recent messages when summarization fails", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    for (
      let index = 1;
      index <= 24;
      index++
    ) {
      await createChatMessage(
        conversation.id,
        index % 2 === 0
          ? "assistant"
          : "user",
        `Fallback message ${index}`
      );
    }

    generateTextMock.mockRejectedValueOnce(
      new Error(
        "Summary generation failed"
      )
    );

    const result = await chatService({
      userId: userAId,
      conversationId:
        conversation.id,
      message:
        "Continue despite summary failure.",
    });

    expect(result.answer).toBe(
      "Mocked assistant response."
    );

    expect(
      generateTextMock
    ).toHaveBeenCalledTimes(1);

    expect(
      runOrchestratorMock
    ).toHaveBeenCalledTimes(1);

    const orchestratorInput =
      runOrchestratorMock.mock.calls[0][0];

    expect(
      orchestratorInput.contextualInput
    ).not.toContain(
      "Conversation summary:"
    );

    expect(
      orchestratorInput.contextualInput
    ).toContain(
      "Recent conversation:"
    );

    expect(
      orchestratorInput.contextualInput
    ).toContain(
      "Fallback message 13"
    );

    expect(
      orchestratorInput.contextualInput
    ).toContain(
      "Fallback message 24"
    );

    expect(
      orchestratorInput.contextualInput
    ).not.toContain(
      "Fallback message 1\n"
    );

    const persisted =
      await findChatConversationById(
        conversation.id,
        userAId
      );

    expect(
      persisted?.summary
    ).toBeNull();

    expect(
      persisted
        ?.summarizedThroughMessageId
    ).toBeNull();
  });

  it("rejects a conversation owned by another user", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    await expect(
      chatService({
        userId: userBId,
        conversationId:
          conversation.id,
        message:
          "Unauthorized access",
      })
    ).rejects.toThrow(
      "Chat conversation not found."
    );

    expect(
      runOrchestratorMock
    ).not.toHaveBeenCalled();

    expect(
      generateTextMock
    ).not.toHaveBeenCalled();
  });

  it("rejects an empty message before calling the orchestrator", async () => {
    await expect(
      chatService({
        userId: userAId,
        message: "   ",
      })
    ).rejects.toThrow(
      "Message is required."
    );

    expect(
      runOrchestratorMock
    ).not.toHaveBeenCalled();

    expect(
      generateTextMock
    ).not.toHaveBeenCalled();
  });

  it("rejects a message longer than 4000 characters", async () => {
    await expect(
      chatService({
        userId: userAId,
        message: "a".repeat(4001),
      })
    ).rejects.toThrow(
      "Message exceeds the maximum length of 4000 characters."
    );

    expect(
      runOrchestratorMock
    ).not.toHaveBeenCalled();

    expect(
      generateTextMock
    ).not.toHaveBeenCalled();
  });

  it("does not create a new conversation when the orchestrator fails", async () => {
    const before =
      await getChatConversations(
        userAId
      );

    runOrchestratorMock.mockRejectedValueOnce(
      new Error(
        "Mock orchestrator failure"
      )
    );

    await expect(
      chatService({
        userId: userAId,
        message:
          "This request fails",
      })
    ).rejects.toThrow(
      "Mock orchestrator failure"
    );

    const after =
      await getChatConversations(
        userAId
      );

    expect(after).toHaveLength(
      before.length
    );
  });

  it("does not create a project conversation when the orchestrator fails", async () => {
    const before =
      await getChatConversations(
        userAId
      );

    runOrchestratorMock.mockRejectedValueOnce(
      new Error(
        "Mock project orchestrator failure"
      )
    );

    await expect(
      chatService({
        userId: userAId,
        projectId: projectAId,
        message:
          "Project request that fails",
      })
    ).rejects.toThrow(
      "Mock project orchestrator failure"
    );

    const after =
      await getChatConversations(
        userAId
      );

    expect(after).toHaveLength(
      before.length
    );
  });

  it("lists only conversations belonging to the user", async () => {
    const conversationA =
      await createChatConversation(
        userAId,
        null,
        projectAId
      );

    const conversationB =
      await createChatConversation(
        userBId,
        null,
        projectBId
      );

    const conversations =
      await getChatConversations(
        userAId
      );

    expect(
      conversations.some(
        (conversation) =>
          conversation.id ===
          conversationA.id
      )
    ).toBe(true);

    expect(
      conversations.some(
        (conversation) =>
          conversation.id ===
          conversationB.id
      )
    ).toBe(false);

    const found =
      conversations.find(
        (conversation) =>
          conversation.id ===
          conversationA.id
      );

    expect(
      found?.projectId
    ).toBe(projectAId);
  });

  it("returns ordered messages from an owned conversation", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    await createChatMessage(
      conversation.id,
      "user",
      "First"
    );

    await createChatMessage(
      conversation.id,
      "assistant",
      "Second"
    );

    const messages =
      await getChatConversationMessages(
        conversation.id,
        userAId
      );

    expect(
      messages.map(
        (message) => message.content
      )
    ).toEqual([
      "First",
      "Second",
    ]);
  });

  it("does not allow another user to read conversation messages", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    await expect(
      getChatConversationMessages(
        conversation.id,
        userBId
      )
    ).rejects.toThrow(
      "Chat conversation not found."
    );
  });
  it("renames a general conversation", async () => {
    const conversation =
      await createChatConversation(
        userAId,
        "Original title"
      );

    const updated =
      await renameChatConversation(
        conversation.id,
        userAId,
        "  Renamed conversation  "
      );

    expect(updated.id).toBe(
      conversation.id
    );

    expect(updated.title).toBe(
      "Renamed conversation"
    );

    const persisted =
      await findChatConversationById(
        conversation.id,
        userAId
      );

    expect(persisted?.title).toBe(
      "Renamed conversation"
    );
  });

  it("rejects an empty chat title", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    await expect(
      renameChatConversation(
        conversation.id,
        userAId,
        "   "
      )
    ).rejects.toThrow(
      "Chat title is required."
    );
  });

  it("rejects a chat title longer than 120 characters", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    await expect(
      renameChatConversation(
        conversation.id,
        userAId,
        "a".repeat(121)
      )
    ).rejects.toThrow(
      "Chat title exceeds the maximum length of 120 characters."
    );
  });

  it("does not allow another user to rename a conversation", async () => {
    const conversation =
      await createChatConversation(
        userAId,
        "Protected title"
      );

    await expect(
      renameChatConversation(
        conversation.id,
        userBId,
        "Unauthorized rename"
      )
    ).rejects.toThrow(
      "Chat conversation not found."
    );

    const persisted =
      await findChatConversationById(
        conversation.id,
        userAId
      );

    expect(persisted?.title).toBe(
      "Protected title"
    );
  });

  it("does not allow renaming a project conversation", async () => {
    const conversation =
      await createChatConversation(
        userAId,
        "Project chat",
        projectAId
      );

    await expect(
      renameChatConversation(
        conversation.id,
        userAId,
        "Renamed project chat"
      )
    ).rejects.toThrow(
      "Project chat conversations cannot be renamed."
    );

    const persisted =
      await findChatConversationById(
        conversation.id,
        userAId
      );

    expect(persisted?.title).toBe(
      "Project chat"
    );
  });

  it("deletes a general conversation", async () => {
    const conversation =
      await createChatConversation(
        userAId,
        "Conversation to delete"
      );

    await createChatMessage(
      conversation.id,
      "user",
      "Message to delete"
    );

    await deleteFreeChatConversation(
      conversation.id,
      userAId
    );

    const persisted =
      await findChatConversationById(
        conversation.id,
        userAId
      );

    expect(persisted).toBeNull();
  });

  it("does not allow another user to delete a conversation", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    await expect(
      deleteFreeChatConversation(
        conversation.id,
        userBId
      )
    ).rejects.toThrow(
      "Chat conversation not found."
    );

    const persisted =
      await findChatConversationById(
        conversation.id,
        userAId
      );

    expect(persisted).not.toBeNull();
  });

  it("does not allow deleting a project conversation", async () => {
    const conversation =
      await createChatConversation(
        userAId,
        null,
        projectAId
      );

    await expect(
      deleteFreeChatConversation(
        conversation.id,
        userAId
      )
    ).rejects.toThrow(
      "Project chat conversations cannot be deleted."
    );

    const persisted =
      await findChatConversationById(
        conversation.id,
        userAId
      );

    expect(persisted).not.toBeNull();
  });
});