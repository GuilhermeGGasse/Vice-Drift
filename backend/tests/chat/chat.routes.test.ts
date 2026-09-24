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

const { runOrchestratorMock } = vi.hoisted(() => ({
  runOrchestratorMock: vi.fn(),
}));

vi.mock(
  "../../orchestrate/orchestrator/orchestrator.service.js",
  () => ({
    runOrchestrator: runOrchestratorMock,
  })
);

import { buildServer } from "../../src/server.js";

import {
  createUser,
  deleteUser,
} from "../../services/auth/user.repository.js";

import {
  createChatConversation,
  createChatMessage,
} from "../../domains/chat/chat.repository.js";

import {
  OutOfDomainError,
} from "../../orchestrate/errors/domain.errors.js";

import {
  createProject,
  deleteProject,
} from "../../domains/projects/project.repository.js";

const server = buildServer();

let userAId: string;
let userBId: string;

let tokenA: string;
let tokenB: string;

let projectAId: string;
let projectA2Id: string;
let projectBId: string;

beforeAll(async () => {
  await server.ready();

  const uniqueSuffix = Date.now();

  const userA = await createUser({
    email:
      `chat-routes-a-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Chat Routes Test A",
  });

  const userB = await createUser({
    email:
      `chat-routes-b-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Chat Routes Test B",
  });

  userAId = userA.id;
  userBId = userB.id;

  const projectA = await createProject({
    userId: userAId,
    name: "Chat Routes Project A",
  });

  const projectA2 = await createProject({
    userId: userAId,
    name: "Chat Routes Project A2",
  });

  const projectB = await createProject({
    userId: userBId,
    name: "Chat Routes Project B",
  });

  projectAId = projectA.id;
  projectA2Id = projectA2.id;
  projectBId = projectB.id;

  tokenA = server.jwt.sign({
    userId: userA.id,
    email: userA.email,
  });

  tokenB = server.jwt.sign({
    userId: userB.id,
    email: userB.email,
  });
});

beforeEach(() => {
  runOrchestratorMock.mockReset();

  runOrchestratorMock.mockResolvedValue({
    output: "Mocked assistant response.",
    contextUsed: [],
    metadata: {
      model: "test-model",
      ragUsed: true,
      retrievedContexts: 0,
    },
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

  await server.close();
});

describe("chat.routes", () => {
  it("returns 401 when POST /chat is called without JWT", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/chat",
      payload: {
        message: "Tell me about GTA 6.",
      },
    });

    expect(response.statusCode).toBe(401);
  });

  it("returns 400 when the chat message is empty", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/chat",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        message: "   ",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error: "Message is required.",
    });

    expect(
      runOrchestratorMock
    ).not.toHaveBeenCalled();
  });

  it("returns 400 when conversationId is invalid", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/chat",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        message: "Tell me about GTA 6.",
        conversationId: "   ",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error:
        "conversationId must be a valid string.",
    });
  });

  it("creates a conversation through POST /chat", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/chat",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        message: "Tell me about GTA 6.",
      },
    });

    expect(response.statusCode).toBe(200);

    const body = response.json();

    expect(body.conversationId).toBeTruthy();

    expect(body.answer).toBe(
      "Mocked assistant response."
    );

    expect(body.sources).toEqual([]);

    expect(body.metadata).toEqual({
      model: "test-model",
      retrievedContexts: 0,
    });
  });

  it("continues an existing conversation through POST /chat", async () => {
    const conversation =
      await createChatConversation(userAId);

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

    const response = await server.inject({
      method: "POST",
      url: "/chat",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        conversationId: conversation.id,
        message: "And who is Jason?",
      },
    });

    expect(response.statusCode).toBe(200);

    const body = response.json();

    expect(body.conversationId).toBe(
      conversation.id
    );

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

  it("returns 404 when continuing a nonexistent conversation", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/chat",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        conversationId: "999999999",
        message: "Continue.",
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Chat conversation not found.",
    });
  });

  it("does not allow another user to continue the conversation", async () => {
    const conversation =
      await createChatConversation(userAId);

    const response = await server.inject({
      method: "POST",
      url: "/chat",
      headers: {
        authorization: `Bearer ${tokenB}`,
      },
      payload: {
        conversationId: conversation.id,
        message: "Continue this conversation.",
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Chat conversation not found.",
    });
  });

  it("returns 400 when the domain guardrail rejects the request", async () => {
    runOrchestratorMock.mockRejectedValueOnce(
      new OutOfDomainError()
    );

    const response = await server.inject({
      method: "POST",
      url: "/chat",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        message:
          "Explain PostgreSQL logical replication.",
      },
    });

    expect(response.statusCode).toBe(400);

    const body = response.json();

    expect(body.error).toBe(
      "ViceDrift only supports GTA 6 and GTA 6 content-creation requests."
    );
  });

  it("lists only conversations belonging to the authenticated user", async () => {
    const conversationA =
      await createChatConversation(userAId);

    await createChatConversation(userBId);

    const response = await server.inject({
      method: "GET",
      url: "/chat/conversations",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(200);

    const body = response.json();

    expect(Array.isArray(body)).toBe(true);

    expect(
      body.some(
        (conversation: {
          id: string;
        }) =>
          conversation.id ===
          conversationA.id
      )
    ).toBe(true);

    expect(
      body.every(
        (conversation: {
          userId: string;
        }) =>
          conversation.userId === userAId
      )
    ).toBe(true);
  });

  it("returns messages from an owned conversation", async () => {
    const conversation =
      await createChatConversation(userAId);

    await createChatMessage(
      conversation.id,
      "user",
      "Persisted question"
    );

    await createChatMessage(
      conversation.id,
      "assistant",
      "Persisted answer"
    );

    const response = await server.inject({
      method: "GET",
      url:
        `/chat/conversations/${conversation.id}/messages`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(200);

    const body = response.json();

    expect(body).toHaveLength(2);

    expect(body[0]).toMatchObject({
      conversationId: conversation.id,
      role: "user",
      content: "Persisted question",
    });

    expect(body[1]).toMatchObject({
      conversationId: conversation.id,
      role: "assistant",
      content: "Persisted answer",
    });
  });

  it("returns 404 when another user tries to read conversation messages", async () => {
    const conversation =
      await createChatConversation(userAId);

    await createChatMessage(
      conversation.id,
      "user",
      "Private message"
    );

    const response = await server.inject({
      method: "GET",
      url:
        `/chat/conversations/${conversation.id}/messages`,
      headers: {
        authorization: `Bearer ${tokenB}`,
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Chat conversation not found.",
    });
  });

  it("returns 404 for messages of a nonexistent conversation", async () => {
    const response = await server.inject({
      method: "GET",
      url:
        "/chat/conversations/999999999/messages",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Chat conversation not found.",
    });
  });

  it("requires authentication to list conversations", async () => {
    const response = await server.inject({
      method: "GET",
      url: "/chat/conversations",
    });

    expect(response.statusCode).toBe(401);
  });

  it("requires authentication to read conversation messages", async () => {
    const response = await server.inject({
      method: "GET",
      url:
        "/chat/conversations/1/messages",
    });

    expect(response.statusCode).toBe(401);
  });
  it("returns 400 when projectId is invalid", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/chat",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        message: "Tell me about GTA 6.",
        projectId: "   ",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error: "projectId must be a valid string.",
    });
  });

  it("creates a conversation linked to an owned project", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/chat",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        message: "Project chat message",
        projectId: projectAId,
      },
    });

    expect(response.statusCode).toBe(200);

    const body = response.json();

    expect(body.projectId).toBe(projectAId);

    expect(
      runOrchestratorMock
    ).toHaveBeenCalledWith({
      type: "chat",
      input: "Project chat message",
      contextualInput: undefined,
      projectId: projectAId,
      useRag: true,
      topK: 5,
    });
  });

  it("returns 404 for a nonexistent project", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/chat",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        message: "Project chat message",
        projectId: "999999999",
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Project not found.",
    });

    expect(
      runOrchestratorMock
    ).not.toHaveBeenCalled();
  });

  it("returns 404 for another user's project", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/chat",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        message: "Foreign project",
        projectId: projectBId,
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Project not found.",
    });
  });

  it("returns 400 when trying to change the project of an existing conversation", async () => {
    const conversation =
      await createChatConversation(
        userAId,
        null,
        projectAId
      );

    const response = await server.inject({
      method: "POST",
      url: "/chat",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        message: "Try changing project",
        conversationId: conversation.id,
        projectId: projectA2Id,
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error:
        "Conversation project cannot be changed.",
    });

    expect(
      runOrchestratorMock
    ).not.toHaveBeenCalled();
  });

  it("lists projectId in chat conversations", async () => {
    const conversation =
      await createChatConversation(
        userAId,
        null,
        projectAId
      );

    const response = await server.inject({
      method: "GET",
      url: "/chat/conversations",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(200);

    const body = response.json();

    const found = body.find(
      (item: { id: string }) =>
        item.id === conversation.id
    );

    expect(found).toBeTruthy();

    expect(found.projectId).toBe(
      projectAId
    );
  });
  it("renames a general conversation", async () => {
    const conversation =
      await createChatConversation(
        userAId,
        "Original title"
      );

    const response = await server.inject({
      method: "PATCH",
      url: `/chat/conversations/${conversation.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        title: "  Renamed conversation  ",
      },
    });

    expect(response.statusCode).toBe(200);

    expect(response.json()).toMatchObject({
      id: conversation.id,
      userId: userAId,
      projectId: null,
      title: "Renamed conversation",
    });
  });

  it("returns 400 when the chat title is empty", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    const response = await server.inject({
      method: "PATCH",
      url: `/chat/conversations/${conversation.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        title: "   ",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error: "Chat title is required.",
    });
  });

  it("returns 400 when the chat title exceeds 120 characters", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    const response = await server.inject({
      method: "PATCH",
      url: `/chat/conversations/${conversation.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        title: "a".repeat(121),
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error:
        "Chat title exceeds the maximum length of 120 characters.",
    });
  });

  it("returns 404 when renaming a nonexistent conversation", async () => {
    const response = await server.inject({
      method: "PATCH",
      url: "/chat/conversations/999999999",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        title: "New title",
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Chat conversation not found.",
    });
  });

  it("returns 404 when another user tries to rename a conversation", async () => {
    const conversation =
      await createChatConversation(
        userAId,
        "Private title"
      );

    const response = await server.inject({
      method: "PATCH",
      url: `/chat/conversations/${conversation.id}`,
      headers: {
        authorization: `Bearer ${tokenB}`,
      },
      payload: {
        title: "Unauthorized rename",
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Chat conversation not found.",
    });
  });

  it("returns 409 when trying to rename a project conversation", async () => {
    const conversation =
      await createChatConversation(
        userAId,
        "Project chat",
        projectAId
      );

    const response = await server.inject({
      method: "PATCH",
      url: `/chat/conversations/${conversation.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        title: "Renamed project chat",
      },
    });

    expect(response.statusCode).toBe(409);

    expect(response.json()).toEqual({
      error:
        "Project chat conversations cannot be renamed.",
    });
  });

  it("requires authentication to rename a conversation", async () => {
    const response = await server.inject({
      method: "PATCH",
      url: "/chat/conversations/1",
      payload: {
        title: "New title",
      },
    });

    expect(response.statusCode).toBe(401);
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
      "Message that should be deleted"
    );

    const response = await server.inject({
      method: "DELETE",
      url: `/chat/conversations/${conversation.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(204);

    const messagesResponse =
      await server.inject({
        method: "GET",
        url:
          `/chat/conversations/${conversation.id}/messages`,
        headers: {
          authorization: `Bearer ${tokenA}`,
        },
      });

    expect(
      messagesResponse.statusCode
    ).toBe(404);
  });

  it("returns 404 when deleting a nonexistent conversation", async () => {
    const response = await server.inject({
      method: "DELETE",
      url: "/chat/conversations/999999999",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Chat conversation not found.",
    });
  });

  it("returns 404 when another user tries to delete a conversation", async () => {
    const conversation =
      await createChatConversation(
        userAId
      );

    const response = await server.inject({
      method: "DELETE",
      url: `/chat/conversations/${conversation.id}`,
      headers: {
        authorization: `Bearer ${tokenB}`,
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Chat conversation not found.",
    });

    const ownerResponse =
      await server.inject({
        method: "GET",
        url:
          `/chat/conversations/${conversation.id}/messages`,
        headers: {
          authorization: `Bearer ${tokenA}`,
        },
      });

    expect(
      ownerResponse.statusCode
    ).toBe(200);
  });

  it("returns 409 when trying to delete a project conversation", async () => {
    const conversation =
      await createChatConversation(
        userAId,
        null,
        projectAId
      );

    const response = await server.inject({
      method: "DELETE",
      url: `/chat/conversations/${conversation.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(409);

    expect(response.json()).toEqual({
      error:
        "Project chat conversations cannot be deleted.",
    });

    const messagesResponse =
      await server.inject({
        method: "GET",
        url:
          `/chat/conversations/${conversation.id}/messages`,
        headers: {
          authorization: `Bearer ${tokenA}`,
        },
      });

    expect(
      messagesResponse.statusCode
    ).toBe(200);
  });

  it("requires authentication to delete a conversation", async () => {
    const response = await server.inject({
      method: "DELETE",
      url: "/chat/conversations/1",
    });

    expect(response.statusCode).toBe(401);
  });
});