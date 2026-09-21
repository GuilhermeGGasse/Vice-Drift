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
  createResearch,
  updateResearchResult,
} from "../../domains/researchs/research.repository.js";

import {
  createIdea,
} from "../../domains/ideas/idea.repository.js";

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

let completedResearchId: string;
let pendingResearchId: string;
let otherProjectResearchId: string;
let userBResearchId: string;

beforeAll(async () => {
  await server.ready();

  const uniqueSuffix = Date.now();

  const userA = await createUser({
    email: `idea-routes-a-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Idea Routes Test A",
  });

  const userB = await createUser({
    email: `idea-routes-b-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Idea Routes Test B",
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
    name: "Idea Routes Project A",
  });

  const projectA2 = await createProject({
    userId: userAId,
    name: "Idea Routes Project A2",
  });

  const projectB = await createProject({
    userId: userBId,
    name: "Idea Routes Project B",
  });

  projectAId = projectA.id;
  projectA2Id = projectA2.id;
  projectBId = projectB.id;

  const completedResearch =
    await createResearch({
      userId: userAId,
      projectId: projectAId,
      query: "Completed idea route research",
    });

  completedResearchId =
    completedResearch.id;

  await updateResearchResult({
    id: completedResearch.id,
    userId: userAId,
    result:
      "Completed research context for idea routes.",
    status: "completed",
  });

  const pendingResearch =
    await createResearch({
      userId: userAId,
      projectId: projectAId,
      query: "Pending idea route research",
    });

  pendingResearchId =
    pendingResearch.id;

  const otherProjectResearch =
    await createResearch({
      userId: userAId,
      projectId: projectA2Id,
      query:
        "Research from another owned project",
    });

  otherProjectResearchId =
    otherProjectResearch.id;

  await updateResearchResult({
    id: otherProjectResearch.id,
    userId: userAId,
    result:
      "Research belonging to project A2.",
    status: "completed",
  });

  const userBResearch =
    await createResearch({
      userId: userBId,
      projectId: projectBId,
      query: "User B private research",
    });

  userBResearchId =
    userBResearch.id;

  await updateResearchResult({
    id: userBResearch.id,
    userId: userBId,
    result: "Private user B context.",
    status: "completed",
  });
});

beforeEach(() => {
  runOrchestratorMock.mockReset();

  runOrchestratorMock.mockResolvedValue({
    output: [
      "TITLE: Generated Route Idea",
      "DESCRIPTION: Generated route description.",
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
      DELETE FROM ideas
      WHERE user_id = $1
         OR user_id = $2
    `,
    [
      userAId,
      userBId,
    ]
  );

  await cleanupPool.query(
    `
      DELETE FROM research
      WHERE user_id = $1
         OR user_id = $2
    `,
    [
      userAId,
      userBId,
    ]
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

describe("idea.routes", () => {
  it("requires authentication to create an idea", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/ideas",
      payload: {
        projectId: projectAId,
        title: "Unauthorized Idea",
        description: "Should fail",
      },
    });

    expect(response.statusCode).toBe(401);
  });

  it("creates a manual idea", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/ideas",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectAId,
        title: "  Manual Route Idea  ",
        description:
          "  Manual route description  ",
        type: "other",
      },
    });

    expect(response.statusCode).toBe(201);

    expect(response.json()).toMatchObject({
      projectId: projectAId,
      researchId: null,
      title: "Manual Route Idea",
      description:
        "Manual route description",
      type: "other",
      status: "draft",
    });
  });

  it("returns 400 when required manual idea fields are missing", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/ideas",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: "",
        title: "",
        description: "",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error:
        "projectId, title and description are required.",
    });
  });

  it("returns 400 for invalid researchId", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/ideas",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectAId,
        researchId: "   ",
        title: "Idea",
        description: "Description",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error:
        "researchId must be a valid string.",
    });
  });

  it("returns 404 when manually creating an idea for another user's project", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/ideas",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectBId,
        title: "Unauthorized",
        description: "Should fail",
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error:
        "Project or research not found.",
    });
  });

  it("generates an idea without research", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/ideas/generate",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectAId,
        prompt:
          "  Generate a GTA 6 content idea.  ",
        type: "other",
      },
    });

    expect(response.statusCode).toBe(201);

    expect(response.json()).toMatchObject({
      projectId: projectAId,
      researchId: null,
      title: "Generated Route Idea",
      description:
        "Generated route description.",
      status: "generated",
    });

    expect(
      runOrchestratorMock
    ).toHaveBeenCalledWith({
      type: "idea_generation",
      input:
        "Generate a GTA 6 content idea.",
      contextualInput: undefined,
      projectId: projectAId,
      useRag: true,
      topK: 5,
    });
  });

  it("generates an idea using completed research", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/ideas/generate",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectAId,
        researchId:
          completedResearchId,
        prompt:
          "Generate from completed research.",
        type: "other",
      },
    });

    expect(response.statusCode).toBe(201);

    expect(response.json()).toMatchObject({
      projectId: projectAId,
      researchId:
        completedResearchId,
      status: "generated",
    });

    expect(
      runOrchestratorMock
    ).toHaveBeenCalledWith({
      type: "idea_generation",
      input:
        "Generate from completed research.",
      contextualInput:
        "Completed research context for idea routes.",
      projectId: projectAId,
      useRag: true,
      topK: 5,
    });
  });

  it("returns 400 when generation fields are missing", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/ideas/generate",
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

  it("returns 409 when selected research is not completed", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/ideas/generate",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectAId,
        researchId:
          pendingResearchId,
        prompt:
          "Generate from pending research.",
      },
    });

    expect(response.statusCode).toBe(409);

    expect(response.json()).toEqual({
      error:
        "Selected research is not completed.",
    });

    expect(
      runOrchestratorMock
    ).not.toHaveBeenCalled();
  });

  it("returns 400 when research belongs to another project", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/ideas/generate",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectAId,
        researchId:
          otherProjectResearchId,
        prompt:
          "Use research from another project.",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error:
        "Research does not belong to this project.",
    });
  });

  it("returns 404 when selected research belongs to another user", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/ideas/generate",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectAId,
        researchId:
          userBResearchId,
        prompt:
          "Try private research.",
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error:
        "Project or research not found.",
    });
  });

  it("returns 400 when the domain guardrail rejects generation", async () => {
    runOrchestratorMock.mockRejectedValueOnce(
      new OutOfDomainError()
    );

    const response = await server.inject({
      method: "POST",
      url: "/ideas/generate",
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

  it("returns 500 when generated output has invalid format", async () => {
    runOrchestratorMock.mockResolvedValueOnce({
      output:
        "Invalid generated format.",
      contextUsed: [],
      metadata: {
        model: "test-model",
        ragUsed: true,
        retrievedContexts: 0,
      },
    });

    const response = await server.inject({
      method: "POST",
      url: "/ideas/generate",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectAId,
        prompt:
          "Generate malformed result.",
      },
    });

    expect(response.statusCode).toBe(500);

    expect(response.json()).toEqual({
      error:
        "Failed to generate idea.",
    });
  });

  it("retrieves an owned idea by id", async () => {
    const idea = await createIdea({
      userId: userAId,
      projectId: projectAId,
      researchId: null,
      title: "Owned Route Idea",
      description:
        "Owned route description",
      type: "other",
    });

    const response = await server.inject({
      method: "GET",
      url: `/ideas/${idea.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(200);

    expect(response.json()).toMatchObject({
      id: idea.id,
      projectId: projectAId,
      title: "Owned Route Idea",
    });
  });

  it("returns 404 when another user retrieves the idea", async () => {
    const idea = await createIdea({
      userId: userAId,
      projectId: projectAId,
      researchId: null,
      title: "Private Route Idea",
      description: "Private",
      type: "other",
    });

    const response = await server.inject({
      method: "GET",
      url: `/ideas/${idea.id}`,
      headers: {
        authorization: `Bearer ${tokenB}`,
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Idea not found.",
    });
  });

  it("lists ideas only for the authenticated user and project", async () => {
    const idea = await createIdea({
      userId: userAId,
      projectId: projectAId,
      researchId: null,
      title: "Listed Route Idea",
      description:
        "Listed description",
      type: "other",
    });

    const response = await server.inject({
      method: "GET",
      url:
        `/projects/${projectAId}/ideas`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(200);

    const body = response.json();

    expect(
      body.some(
        (item: { id: string }) =>
          item.id === idea.id
      )
    ).toBe(true);

    const unauthorized =
      await server.inject({
        method: "GET",
        url:
          `/projects/${projectAId}/ideas`,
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

  it("updates an owned idea", async () => {
    const idea = await createIdea({
      userId: userAId,
      projectId: projectAId,
      researchId: null,
      title: "Before Route Update",
      description:
        "Before description",
      type: "other",
    });

    const response = await server.inject({
      method: "PATCH",
      url: `/ideas/${idea.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        title: "  After Route Update  ",
        description:
          "  After route description  ",
        status: "generated",
      },
    });

    expect(response.statusCode).toBe(200);

    expect(response.json()).toMatchObject({
      id: idea.id,
      title: "After Route Update",
      description:
        "After route description",
      status: "generated",
    });
  });

  it("returns 400 when update title is empty", async () => {
    const idea = await createIdea({
      userId: userAId,
      projectId: projectAId,
      researchId: null,
      title: "Valid Route Idea",
      description:
        "Valid description",
      type: "other",
    });

    const response = await server.inject({
      method: "PATCH",
      url: `/ideas/${idea.id}`,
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
        "Idea title cannot be empty.",
    });
  });

  it("returns 404 when another user updates the idea", async () => {
    const idea = await createIdea({
      userId: userAId,
      projectId: projectAId,
      researchId: null,
      title: "Protected Route Update",
      description: "Protected",
      type: "other",
    });

    const response = await server.inject({
      method: "PATCH",
      url: `/ideas/${idea.id}`,
      headers: {
        authorization: `Bearer ${tokenB}`,
      },
      payload: {
        title: "Unauthorized",
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Idea not found.",
    });
  });

  it("deletes an owned idea", async () => {
    const idea = await createIdea({
      userId: userAId,
      projectId: projectAId,
      researchId: null,
      title: "Delete Route Idea",
      description:
        "Delete description",
      type: "other",
    });

    const response = await server.inject({
      method: "DELETE",
      url: `/ideas/${idea.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(204);

    const getResponse =
      await server.inject({
        method: "GET",
        url: `/ideas/${idea.id}`,
        headers: {
          authorization:
            `Bearer ${tokenA}`,
        },
      });

    expect(
      getResponse.statusCode
    ).toBe(404);
  });

  it("returns 404 when another user deletes the idea", async () => {
    const idea = await createIdea({
      userId: userAId,
      projectId: projectAId,
      researchId: null,
      title: "Protected Route Delete",
      description: "Protected",
      type: "other",
    });

    const response = await server.inject({
      method: "DELETE",
      url: `/ideas/${idea.id}`,
      headers: {
        authorization: `Bearer ${tokenB}`,
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Idea not found.",
    });

    const ownerResponse =
      await server.inject({
        method: "GET",
        url: `/ideas/${idea.id}`,
        headers: {
          authorization:
            `Bearer ${tokenA}`,
        },
      });

    expect(
      ownerResponse.statusCode
    ).toBe(200);
  });

  it("requires authentication to retrieve ideas", async () => {
    const response = await server.inject({
      method: "GET",
      url: "/ideas/1",
    });

    expect(response.statusCode).toBe(401);
  });

  it("requires authentication to update ideas", async () => {
    const response = await server.inject({
      method: "PATCH",
      url: "/ideas/1",
      payload: {
        title: "Unauthorized",
      },
    });

    expect(response.statusCode).toBe(401);
  });

  it("requires authentication to delete ideas", async () => {
    const response = await server.inject({
      method: "DELETE",
      url: "/ideas/1",
    });

    expect(response.statusCode).toBe(401);
  });
});