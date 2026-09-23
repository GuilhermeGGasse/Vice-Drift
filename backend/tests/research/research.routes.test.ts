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
} from "../../domains/researchs/research.repository.js";

import {
  OutOfDomainError,
} from "../../orchestrate/errors/domain.errors.js";

import {
  createIdea,
  deleteIdea,
} from "../../domains/ideas/idea.repository.js";

const server = buildServer();

const cleanupPool = new Pool({
  connectionString: env.DATABASE_URL,
});

let userAId: string;
let userBId: string;

let tokenA: string;
let tokenB: string;

let projectAId: string;
let projectBId: string;

beforeAll(async () => {
  await server.ready();

  const uniqueSuffix = Date.now();

  const userA = await createUser({
    email: `research-routes-a-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Research Routes Test A",
  });

  const userB = await createUser({
    email: `research-routes-b-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Research Routes Test B",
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
    name: "Research Routes Project A",
  });

  const projectB = await createProject({
    userId: userBId,
    name: "Research Routes Project B",
  });

  projectAId = projectA.id;
  projectBId = projectB.id;
});

beforeEach(() => {
  runOrchestratorMock.mockReset();

  runOrchestratorMock.mockResolvedValue({
    output: "Mocked route research result.",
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

describe("research.routes", () => {
  it("requires authentication to create research", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/research",
      payload: {
        projectId: projectAId,
        query: "Test research",
      },
    });

    expect(response.statusCode).toBe(401);
  });

  it("returns 400 when projectId or query is missing", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/research",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: "",
        query: "",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error:
        "projectId and query are required.",
    });

    expect(
      runOrchestratorMock
    ).not.toHaveBeenCalled();
  });

  it("creates and processes research for an owned project", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/research",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectAId,
        query:
          "  What is known about GTA 6 vehicles?  ",
      },
    });

    expect(response.statusCode).toBe(201);

    const body = response.json();

    expect(body.projectId).toBe(
      projectAId
    );

    expect(body.query).toBe(
      "What is known about GTA 6 vehicles?"
    );

    expect(body.result).toBe(
      "Mocked route research result."
    );

    expect(body.status).toBe(
      "completed"
    );

    expect(
      runOrchestratorMock
    ).toHaveBeenCalledWith({
      type: "research",
      input:
        "What is known about GTA 6 vehicles?",
      useRag: true,
      topK: 5,
      projectId: projectAId,
    });
  });

  it("returns 404 when creating research for another user's project", async () => {
    const response = await server.inject({
      method: "POST",
      url: "/research",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectBId,
        query: "Unauthorized research",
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

  it("returns 400 when the domain guardrail rejects research", async () => {
    runOrchestratorMock.mockRejectedValueOnce(
      new OutOfDomainError()
    );

    const response = await server.inject({
      method: "POST",
      url: "/research",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectAId,
        query:
          "Explain PostgreSQL replication.",
      },
    });

    expect(response.statusCode).toBe(400);

    expect(response.json()).toEqual({
      error:
        "ViceDrift only supports GTA 6 and GTA 6 content-creation requests.",
    });
  });

  it("persists failed research when orchestration fails", async () => {
    runOrchestratorMock.mockRejectedValueOnce(
      new Error("Mock route failure")
    );

    const query =
      "Research route failure test";

    const response = await server.inject({
      method: "POST",
      url: "/research",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
      payload: {
        projectId: projectAId,
        query,
      },
    });

    expect(response.statusCode).toBe(500);

    expect(response.json()).toEqual({
      error:
        "Failed to create and process research.",
    });

    const result =
      await cleanupPool.query(
        `
          SELECT
            status,
            result
          FROM research
          WHERE user_id = $1
            AND project_id = $2
            AND query = $3
          ORDER BY id DESC
          LIMIT 1
        `,
        [
          userAId,
          projectAId,
          query,
        ]
      );

    expect(result.rowCount).toBe(1);

    expect(
      result.rows[0].status
    ).toBe("failed");

    expect(
      result.rows[0].result
    ).toBe("");
  });

  it("retrieves owned research by id", async () => {
    const research =
      await createResearch({
        userId: userAId,
        projectId: projectAId,
        query: "Owned route research",
      });

    const response = await server.inject({
      method: "GET",
      url: `/research/${research.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(200);

    expect(response.json()).toMatchObject({
      id: research.id,
      projectId: projectAId,
      query: "Owned route research",
      status: "pending",
    });
  });

  it("returns 404 when another user tries to retrieve research", async () => {
    const research =
      await createResearch({
        userId: userAId,
        projectId: projectAId,
        query: "Private route research",
      });

    const response = await server.inject({
      method: "GET",
      url: `/research/${research.id}`,
      headers: {
        authorization: `Bearer ${tokenB}`,
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Research not found.",
    });
  });

  it("returns 404 for nonexistent research", async () => {
    const response = await server.inject({
      method: "GET",
      url: "/research/999999999",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Research not found.",
    });
  });

  it("lists research for the authenticated user's project", async () => {
    const research =
      await createResearch({
        userId: userAId,
        projectId: projectAId,
        query: "List route research",
      });

    const response = await server.inject({
      method: "GET",
      url:
        `/projects/${projectAId}/research`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(200);

    const body = response.json();

    expect(Array.isArray(body)).toBe(true);

    expect(
      body.some(
        (item: {
          id: string;
        }) =>
          item.id === research.id
      )
    ).toBe(true);
  });

  it("returns an empty array when another user lists research from the project", async () => {
    await createResearch({
      userId: userAId,
      projectId: projectAId,
      query: "Hidden route research",
    });

    const response = await server.inject({
      method: "GET",
      url:
        `/projects/${projectAId}/research`,
      headers: {
        authorization: `Bearer ${tokenB}`,
      },
    });

    expect(response.statusCode).toBe(200);

    expect(response.json()).toEqual([]);
  });

  it("requires authentication to retrieve research", async () => {
    const response = await server.inject({
      method: "GET",
      url: "/research/1",
    });

    expect(response.statusCode).toBe(401);
  });

  it("requires authentication to list project research", async () => {
    const response = await server.inject({
      method: "GET",
      url:
        `/projects/${projectAId}/research`,
    });

    expect(response.statusCode).toBe(401);
  });
  it("deletes owned research without linked ideas", async () => {
    const research =
      await createResearch({
        userId: userAId,
        projectId: projectAId,
        query: "Research route delete test",
      });

    const response = await server.inject({
      method: "DELETE",
      url: `/research/${research.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(204);

    const getResponse = await server.inject({
      method: "GET",
      url: `/research/${research.id}`,
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(getResponse.statusCode).toBe(404);
  });

  it("returns 404 when deleting nonexistent research", async () => {
    const response = await server.inject({
      method: "DELETE",
      url: "/research/999999999",
      headers: {
        authorization: `Bearer ${tokenA}`,
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Research not found.",
    });
  });

  it("returns 404 when another user tries to delete research", async () => {
    const research =
      await createResearch({
        userId: userAId,
        projectId: projectAId,
        query:
          "Protected research route delete",
      });

    const response = await server.inject({
      method: "DELETE",
      url: `/research/${research.id}`,
      headers: {
        authorization: `Bearer ${tokenB}`,
      },
    });

    expect(response.statusCode).toBe(404);

    expect(response.json()).toEqual({
      error: "Research not found.",
    });

    const ownerResponse =
      await server.inject({
        method: "GET",
        url: `/research/${research.id}`,
        headers: {
          authorization: `Bearer ${tokenA}`,
        },
      });

    expect(ownerResponse.statusCode).toBe(200);
  });

  it("returns 409 when research has linked ideas", async () => {
    const research =
      await createResearch({
        userId: userAId,
        projectId: projectAId,
        query:
          "Research route linked idea delete",
      });

    const idea =
      await createIdea({
        userId: userAId,
        projectId: projectAId,
        researchId: research.id,
        title: "Linked Route Idea",
        description:
          "Idea linked to research for route delete protection.",
        type: "other",
      });

    try {
      const response =
        await server.inject({
          method: "DELETE",
          url: `/research/${research.id}`,
          headers: {
            authorization:
              `Bearer ${tokenA}`,
          },
        });

      expect(response.statusCode).toBe(409);

      expect(response.json()).toEqual({
        error:
          "Research cannot be deleted because it has linked ideas.",
      });

      const getResponse =
        await server.inject({
          method: "GET",
          url: `/research/${research.id}`,
          headers: {
            authorization:
              `Bearer ${tokenA}`,
          },
        });

      expect(
        getResponse.statusCode
      ).toBe(200);
    } finally {
      await deleteIdea(
        idea.id,
        userAId
      );
    }
  });

  it("requires authentication to delete research", async () => {
    const response =
      await server.inject({
        method: "DELETE",
        url: "/research/1",
      });

    expect(response.statusCode).toBe(401);
  });
});