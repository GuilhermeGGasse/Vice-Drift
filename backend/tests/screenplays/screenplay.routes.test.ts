import "dotenv/config";

import { Pool } from "pg";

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
import { env } from "../../src/config/env.js";

import {
  createUser,
  deleteUser,
} from "../../services/auth/user.repository.js";

import {
  createProject,
  deleteProject,
} from "../../domains/projects/project.repository.js";

import {
  createIdea,
} from "../../domains/ideas/idea.repository.js";

import {
  createScreenplay,
} from "../../domains/screenplays/screenplay.repository.js";

import {
  OutOfDomainError,
} from "../../orchestrate/errors/domain.errors.js";

const server = buildServer();

const cleanupPool = new Pool({
  connectionString: env.DATABASE_URL,
});

let userAId: string;
let userBId: string;

let tokenA: string;
let tokenB: string;

let projectAId: string;
let projectA2Id: string;
let projectBId: string;

let ideaAId: string;
let ideaA2Id: string;
let ideaBId: string;

beforeAll(async () => {
  await server.ready();

  const uniqueSuffix = Date.now();

  const userA = await createUser({
    email: `screenplay-routes-a-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Screenplay Routes Test A",
  });

  const userB = await createUser({
    email: `screenplay-routes-b-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Screenplay Routes Test B",
  });

  userAId = userA.id;
  userBId = userB.id;

  tokenA = server.jwt.sign({
    userId: userA.id,
    email: userA.email,
  });

  tokenB = server.jwt.sign({
    userId: userB.id,
    email: userB.email,
  });

  const projectA = await createProject({
    userId: userAId,
    name: "Screenplay Routes Project A",
  });

  const projectA2 = await createProject({
    userId: userAId,
    name: "Screenplay Routes Project A2",
  });

  const projectB = await createProject({
    userId: userBId,
    name: "Screenplay Routes Project B",
  });

  projectAId = projectA.id;
  projectA2Id = projectA2.id;
  projectBId = projectB.id;

  const ideaA = await createIdea({
    userId: userAId,
    projectId: projectAId,
    researchId: null,
    title: "Primary Route Idea",
    description:
      "Primary route idea description.",
    type: "other",
  });

  const ideaA2 = await createIdea({
    userId: userAId,
    projectId: projectA2Id,
    researchId: null,
    title: "Other Project Route Idea",
    description:
      "Idea belonging to project A2.",
    type: "other",
  });

  const ideaB = await createIdea({
    userId: userBId,
    projectId: projectBId,
    researchId: null,
    title: "User B Route Idea",
    description: "Private idea.",
    type: "other",
  });

  ideaAId = ideaA.id;
  ideaA2Id = ideaA2.id;
  ideaBId = ideaB.id;
});

beforeEach(() => {
  runOrchestratorMock.mockReset();

  runOrchestratorMock.mockResolvedValue({
    output: [
      "TITLE: Generated Route Screenplay",
      "CONTENT: INT. GARAGE - NIGHT",
      "Jason enters the garage.",
    ].join("\n"),
    contextUsed: [],
    metadata: {
      model: "test-model",
      ragUsed: true,
      retrievedContexts: 0,
    },
  });
});

afterAll(async () => {
  await cleanupPool.query(
    `
      DELETE FROM screenplays
      WHERE user_id = $1
         OR user_id = $2
    `,
    [userAId, userBId]
  );

  await cleanupPool.query(
    `
      DELETE FROM ideas
      WHERE user_id = $1
         OR user_id = $2
    `,
    [userAId, userBId]
  );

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

  await cleanupPool.end();

  await server.close();
});

describe("screenplay.routes", () => {
  it("requires authentication to create a screenplay", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/screenplays",
      payload: {
        projectId: projectAId,
        title: "Unauthorized Screenplay",
        content: "Unauthorized content",
      },
    });

    expect(response.statusCode).toBe(401);
  });

  it("creates a manual screenplay", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/screenplays",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectAId,
        title: "  Manual Route Screenplay  ",
        content:
          "  Manual route screenplay content  ",
      },
    });

    expect(response.statusCode).toBe(201);

    expect(response.json()).toMatchObject({
      projectId: projectAId,
      ideaId: null,
      title: "Manual Route Screenplay",
      content:
        "Manual route screenplay content",
      status: "draft",
    });
  });

  it("creates a manual screenplay linked to an owned idea", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/screenplays",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectAId,
        ideaId: ideaAId,
        title: "Idea Route Screenplay",
        content: "Idea screenplay content",
      },
    });

    expect(response.statusCode).toBe(201);

    expect(response.json()).toMatchObject({
      projectId: projectAId,
      ideaId: ideaAId,
      title: "Idea Route Screenplay",
      status: "draft",
    });
  });

  it("returns 400 when required creation fields are missing", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/screenplays",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: "",
        title: "",
        content: "",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error:
        "projectId, title and content are required.",
    });
  });

  it("returns 400 for an invalid ideaId", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/screenplays",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectAId,
        ideaId: "   ",
        title: "Valid title",
        content: "Valid content",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error:
        "ideaId must be a valid string.",
    });
  });

  it("returns 404 when manually creating a screenplay for another user's project", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/screenplays",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectBId,
        title: "Unauthorized",
        content: "Should fail",
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error:
        "Project or idea not found.",
    });
  });

  it("generates a screenplay without an idea", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/screenplays/generate",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectAId,
        prompt:
          "  Generate a GTA 6 screenplay scene.  ",
      },
    });

    expect(response.statusCode).toBe(201);

    expect(response.json()).toMatchObject({
      projectId: projectAId,
      ideaId: null,
      title:
        "Generated Route Screenplay",
      content: [
        "INT. GARAGE - NIGHT",
        "Jason enters the garage.",
      ].join("\n"),
      status: "generated",
    });

    expect(
      runOrchestratorMock
    ).toHaveBeenCalledWith({
      type: "screenplay_generation",
      input:
        "Generate a GTA 6 screenplay scene.",
      contextualInput: undefined,
      projectId: projectAId,
      useRag: true,
      topK: 5,
    });
  });

  it("generates a screenplay using an owned idea", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/screenplays/generate",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectAId,
        ideaId: ideaAId,
        prompt:
          "Turn this idea into a screenplay.",
      },
    });

    expect(response.statusCode).toBe(201);

    expect(response.json()).toMatchObject({
      projectId: projectAId,
      ideaId: ideaAId,
      status: "generated",
    });

    expect(
      runOrchestratorMock
    ).toHaveBeenCalledWith({
      type: "screenplay_generation",
      input:
        "Turn this idea into a screenplay.",
      contextualInput: [
        "IDEA TITLE:",
        "",
        "Primary Route Idea",
        "",
        "IDEA DESCRIPTION:",
        "",
        "Primary route idea description.",
      ].join("\n"),
      projectId: projectAId,
      useRag: true,
      topK: 5,
    });
  });

  it("returns 400 when generation fields are missing", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/screenplays/generate",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: "",
        prompt: "",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error:
        "projectId and prompt are required.",
    });

    expect(
      runOrchestratorMock
    ).not.toHaveBeenCalled();
  });

  it("returns 400 when the idea belongs to another project", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/screenplays/generate",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectAId,
        ideaId: ideaA2Id,
        prompt:
          "Use an idea from another project.",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error:
        "Idea does not belong to this project.",
    });

    expect(
      runOrchestratorMock
    ).not.toHaveBeenCalled();
  });

  it("returns 404 when the idea belongs to another user", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/screenplays/generate",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectAId,
        ideaId: ideaBId,
        prompt:
          "Try another user's idea.",
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error:
        "Project or idea not found.",
    });

    expect(
      runOrchestratorMock
    ).not.toHaveBeenCalled();
  });

  it("returns 400 when the domain guardrail rejects generation", async () => {
    runOrchestratorMock.mockRejectedValueOnce(
      new OutOfDomainError()
    );

    const response = await server.inject({
      method: "POST",
      url: "/screenplays/generate",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectAId,
        prompt:
          "Explain PostgreSQL replication.",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error:
        "ViceDrift only supports GTA 6 and GTA 6 content-creation requests.",
    });
  });

  it("returns 500 when generated output has an invalid format", async () => {
    runOrchestratorMock.mockResolvedValueOnce({
      output:
        "Invalid generated screenplay.",
      contextUsed: [],
      metadata: {
        model: "test-model",
        ragUsed: true,
        retrievedContexts: 0,
      },
    });

    const response = await server.inject({
      method: "POST",
      url: "/screenplays/generate",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectAId,
        prompt:
          "Generate malformed output.",
      },
    });

    expect(response.statusCode).toBe(500);

    expect(response.json()).toEqual({
      error:
        "Failed to generate screenplay.",
    });
  });

  it("retrieves an owned screenplay by id", async () => {
    const screenplay =
      await createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Owned Route Screenplay",
        content: "Owned route content",
      });

    const response = await server.inject({
      method: "GET",
      url:
        `/screenplays/${screenplay.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(200);

    expect(response.json()).toMatchObject({
      id: screenplay.id,
      projectId: projectAId,
      title:
        "Owned Route Screenplay",
    });
  });

  it("returns 404 when another user retrieves the screenplay", async () => {
    const screenplay =
      await createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Private Route Screenplay",
        content: "Private content",
      });

    const response = await server.inject({
      method: "GET",
      url:
        `/screenplays/${screenplay.id}`,
      headers: {
        authorization: `Bearer ${tokenB}`,
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Screenplay not found.",
    });
  });

  it("lists screenplays only for the authenticated user and project", async () => {
    const screenplay =
      await createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Listed Route Screenplay",
        content: "Listed content",
      });

    const response = await server.inject({
      method: "GET",
      url:
        `/projects/${projectAId}/screenplays`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(200);

    const body = response.json();

    expect(
      body.some(
        (item: { id: string }) =>
          item.id === screenplay.id
      )
    ).toBe(true);

    const unauthorized =
      await server.inject({
        method: "GET",
        url:
          `/projects/${projectAId}/screenplays`,
        headers: {
          authorization:
            `Bearer ${tokenB}`,
        },
      });

    expect(
      unauthorized.statusCode
    ).toBe(200);

    expect(
      unauthorized.json()
    ).toEqual([]);
  });

  it("updates an owned screenplay", async () => {
    const screenplay =
      await createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Before Route Update",
        content: "Before content",
      });

    const response = await server.inject({
      method: "PATCH",
      url:
        `/screenplays/${screenplay.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        title: "  After Route Update  ",
        content:
          "  After route content  ",
        status: "generated",
      },
    });

    expect(response.statusCode).toBe(200);

    expect(response.json()).toMatchObject({
      id: screenplay.id,
      title: "After Route Update",
      content: "After route content",
      status: "generated",
    });
  });

  it("returns 400 when update title is not a string", async () => {
    const screenplay =
      await createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Typed Screenplay",
        content: "Typed content",
      });

    const response = await server.inject({
      method: "PATCH",
      url:
        `/screenplays/${screenplay.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        title: 123,
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error: "title must be a string.",
    });
  });

  it("returns 400 when update content is not a string", async () => {
    const screenplay =
      await createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Content Type Screenplay",
        content: "Valid content",
      });

    const response = await server.inject({
      method: "PATCH",
      url:
        `/screenplays/${screenplay.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        content: 123,
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error: "content must be a string.",
    });
  });

  it("returns 400 when updated title is empty", async () => {
    const screenplay =
      await createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Valid Route Screenplay",
        content: "Valid content",
      });

    const response = await server.inject({
      method: "PATCH",
      url:
        `/screenplays/${screenplay.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        title: "   ",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error:
        "Screenplay title cannot be empty.",
    });
  });

  it("returns 400 when updated content is empty", async () => {
    const screenplay =
      await createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Valid Content Screenplay",
        content: "Valid content",
      });

    const response = await server.inject({
      method: "PATCH",
      url:
        `/screenplays/${screenplay.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        content: "   ",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error:
        "Screenplay content cannot be empty.",
    });
  });

  it("returns 404 when another user updates the screenplay", async () => {
    const screenplay =
      await createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Protected Route Update",
        content: "Protected content",
      });

    const response = await server.inject({
      method: "PATCH",
      url:
        `/screenplays/${screenplay.id}`,
      headers: {
        authorization: `Bearer ${tokenB}`,
      },
      payload: {
        title: "Unauthorized",
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Screenplay not found.",
    });
  });

  it("deletes an owned screenplay", async () => {
    const screenplay =
      await createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Delete Route Screenplay",
        content: "Delete content",
      });

    const response = await server.inject({
      method: "DELETE",
      url:
        `/screenplays/${screenplay.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(204);

    const getResponse =
      await server.inject({
        method: "GET",
        url:
          `/screenplays/${screenplay.id}`,
        headers: {
          authorization:
            `Bearer ${tokenA}`,
        },
      });

    expect(
      getResponse.statusCode
    ).toBe(404);
  });

  it("returns 404 when another user deletes the screenplay", async () => {
    const screenplay =
      await createScreenplay({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title:
          "Protected Route Delete",
        content: "Protected content",
      });

    const response = await server.inject({
      method: "DELETE",
      url:
        `/screenplays/${screenplay.id}`,
      headers: {
        authorization: `Bearer ${tokenB}`,
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Screenplay not found.",
    });

    const ownerResponse =
      await server.inject({
        method: "GET",
        url:
          `/screenplays/${screenplay.id}`,
        headers: {
          authorization:
            `Bearer ${tokenA}`,
        },
      });

    expect(
      ownerResponse.statusCode
    ).toBe(200);
  });

  it("requires authentication to retrieve screenplays", async () => {
    const response = await server.inject({
      method: "GET",
      url: "/screenplays/1",
    });

    expect(response.statusCode).toBe(401);
  });

  it("requires authentication to update screenplays", async () => {
    const response = await server.inject({
      method: "PATCH",
      url: "/screenplays/1",
      payload: {
        title: "Unauthorized",
      },
    });

    expect(response.statusCode).toBe(401);
  });

  it("requires authentication to delete screenplays", async () => {
    const response = await server.inject({
      method: "DELETE",
      url: "/screenplays/1",
    });

    expect(response.statusCode).toBe(401);
  });
});