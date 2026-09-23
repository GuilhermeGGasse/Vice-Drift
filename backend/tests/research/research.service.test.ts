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
  findResearchById,
} from "../../domains/researchs/research.repository.js";

import {
  createAndProcessResearch,
  deleteResearchById,
  getResearchById,
  getResearchByProjectId,
} from "../../domains/researchs/research.service.js";

import {
  createIdea,
  deleteIdea,
} from "../../domains/ideas/idea.repository.js";

const cleanupPool = new Pool({
  connectionString: env.DATABASE_URL,
});

let userAId: string;
let userBId: string;

let projectAId: string;
let projectBId: string;

beforeAll(async () => {
  const uniqueSuffix = Date.now();

  const userA = await createUser({
    email: `research-service-a-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Research Service Test A",
  });

  const userB = await createUser({
    email: `research-service-b-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Research Service Test B",
  });

  userAId = userA.id;
  userBId = userB.id;

  const projectA = await createProject({
    userId: userAId,
    name: "Research Service Project A",
  });

  const projectB = await createProject({
    userId: userBId,
    name: "Research Service Project B",
  });

  projectAId = projectA.id;
  projectBId = projectB.id;
});

beforeEach(() => {
  runOrchestratorMock.mockReset();

  runOrchestratorMock.mockResolvedValue({
    output: "Mocked research result.",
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
});

describe("research.service", () => {
  it("creates, processes, and completes research", async () => {
    const research =
      await createAndProcessResearch({
        userId: userAId,
        projectId: projectAId,
        query: "What is known about GTA 6 vehicles?",
      });

    expect(research.projectId).toBe(
      projectAId
    );

    expect(research.query).toBe(
      "What is known about GTA 6 vehicles?"
    );

    expect(research.result).toBe(
      "Mocked research result."
    );

    expect(research.status).toBe(
      "completed"
    );

    expect(
      runOrchestratorMock
    ).toHaveBeenCalledTimes(1);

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

  it("persists completed research in the database", async () => {
    const research =
      await createAndProcessResearch({
        userId: userAId,
        projectId: projectAId,
        query: "Persistence test",
      });

    const persisted =
      await findResearchById(
        research.id,
        userAId
      );

    expect(persisted).not.toBeNull();

    expect(persisted?.status).toBe(
      "completed"
    );

    expect(persisted?.result).toBe(
      "Mocked research result."
    );
  });

  it("marks research as failed when the orchestrator throws", async () => {
    runOrchestratorMock.mockRejectedValueOnce(
      new Error("Mock orchestrator failure")
    );

    await expect(
      createAndProcessResearch({
        userId: userAId,
        projectId: projectAId,
        query: "Research that fails",
      })
    ).rejects.toThrow(
      "Mock orchestrator failure"
    );

    const result =
      await cleanupPool.query(
        `
          SELECT
            id,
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
          "Research that fails",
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

  it("does not allow research creation for another user's project", async () => {
    await expect(
      createAndProcessResearch({
        userId: userAId,
        projectId: projectBId,
        query: "Unauthorized project research",
      })
    ).rejects.toThrow(
      `Project not found or not owned by user: ${projectBId}`
    );

    expect(
      runOrchestratorMock
    ).not.toHaveBeenCalled();
  });

  it("retrieves research by id for the owner", async () => {
    const research =
      await createAndProcessResearch({
        userId: userAId,
        projectId: projectAId,
        query: "Research get by id",
      });

    const found =
      await getResearchById(
        research.id,
        userAId
      );

    expect(found).not.toBeNull();

    expect(found?.id).toBe(
      research.id
    );

    expect(found?.status).toBe(
      "completed"
    );
  });

  it("returns null when another user tries to retrieve research by id", async () => {
    const research =
      await createAndProcessResearch({
        userId: userAId,
        projectId: projectAId,
        query: "Private service research",
      });

    const found =
      await getResearchById(
        research.id,
        userBId
      );

    expect(found).toBeNull();
  });

  it("lists research for a project and user", async () => {
    const research =
      await createAndProcessResearch({
        userId: userAId,
        projectId: projectAId,
        query: "Project research list test",
      });

    const results =
      await getResearchByProjectId(
        projectAId,
        userAId
      );

    expect(
      results.some(
        (item) =>
          item.id === research.id
      )
    ).toBe(true);

    expect(
      results.every(
        (item) =>
          item.projectId ===
          projectAId
      )
    ).toBe(true);
  });

  it("returns an empty array when another user lists research from the project", async () => {
    await createAndProcessResearch({
      userId: userAId,
      projectId: projectAId,
      query: "Hidden project research",
    });

    const results =
      await getResearchByProjectId(
        projectAId,
        userBId
      );

    expect(results).toEqual([]);
  });
  it("deletes research without linked ideas", async () => {
    const research =
      await createAndProcessResearch({
        userId: userAId,
        projectId: projectAId,
        query: "Research service delete test",
      });

    await deleteResearchById(
      research.id,
      userAId
    );

    const deleted =
      await findResearchById(
        research.id,
        userAId
      );

    expect(deleted).toBeNull();
  });

  it("does not allow another user to delete research", async () => {
    const research =
      await createAndProcessResearch({
        userId: userAId,
        projectId: projectAId,
        query: "Protected service research delete",
      });

    await expect(
      deleteResearchById(
        research.id,
        userBId
      )
    ).rejects.toThrow(
      "Research not found."
    );

    const existing =
      await findResearchById(
        research.id,
        userAId
      );

    expect(existing).not.toBeNull();
  });

  it("throws when deleting research that does not exist", async () => {
    await expect(
      deleteResearchById(
        "999999999",
        userAId
      )
    ).rejects.toThrow(
      "Research not found."
    );
  });

  it("does not delete research with linked ideas", async () => {
    const research =
      await createAndProcessResearch({
        userId: userAId,
        projectId: projectAId,
        query:
          "Research service linked idea delete test",
      });

    const idea =
      await createIdea({
        userId: userAId,
        projectId: projectAId,
        researchId: research.id,
        title: "Linked Idea",
        description:
          "Idea linked to research for delete protection test.",
        type: "other",
      });

    try {
      await expect(
        deleteResearchById(
          research.id,
          userAId
        )
      ).rejects.toThrow(
        "Research cannot be deleted because it has linked ideas."
      );

      const existing =
        await findResearchById(
          research.id,
          userAId
        );

      expect(existing).not.toBeNull();
    } finally {
      await deleteIdea(
        idea.id,
        userAId
      );
    }
  });
});