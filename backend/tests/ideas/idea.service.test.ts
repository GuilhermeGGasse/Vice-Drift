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
  createResearch,
  updateResearchResult,
} from "../../domains/researchs/research.repository.js";

import {
  findIdeaById,
} from "../../domains/ideas/idea.repository.js";

import {
  createIdeaService,
  deleteIdeaService,
  generateIdeaService,
  getIdeaById,
  getIdeasByProjectId,
  updateIdeaService,
} from "../../domains/ideas/idea.service.js";

const cleanupPool = new Pool({
  connectionString: env.DATABASE_URL,
});

let userAId: string;
let userBId: string;

let projectAId: string;
let projectA2Id: string;
let projectBId: string;

let completedResearchId: string;
let pendingResearchId: string;
let otherProjectResearchId: string;

beforeAll(async () => {
  const uniqueSuffix = Date.now();

  const userA = await createUser({
    email: `idea-service-a-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Idea Service Test A",
  });

  const userB = await createUser({
    email: `idea-service-b-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Idea Service Test B",
  });

  userAId = userA.id;
  userBId = userB.id;

  const projectA = await createProject({
    userId: userAId,
    name: "Idea Service Project A",
  });

  const projectA2 = await createProject({
    userId: userAId,
    name: "Idea Service Project A2",
  });

  const projectB = await createProject({
    userId: userBId,
    name: "Idea Service Project B",
  });

  projectAId = projectA.id;
  projectA2Id = projectA2.id;
  projectBId = projectB.id;

  const completedResearch =
    await createResearch({
      userId: userAId,
      projectId: projectAId,
      query: "Completed research",
    });

  completedResearchId =
    completedResearch.id;

  await updateResearchResult({
    id: completedResearch.id,
    userId: userAId,
    result:
      "Confirmed GTA 6 research context.",
    status: "completed",
  });

  const pendingResearch =
    await createResearch({
      userId: userAId,
      projectId: projectAId,
      query: "Pending research",
    });

  pendingResearchId =
    pendingResearch.id;

  const otherProjectResearch =
    await createResearch({
      userId: userAId,
      projectId: projectA2Id,
      query: "Other project research",
    });

  otherProjectResearchId =
    otherProjectResearch.id;

  await updateResearchResult({
    id: otherProjectResearch.id,
    userId: userAId,
    result:
      "Research from another project.",
    status: "completed",
  });
});

beforeEach(() => {
  runOrchestratorMock.mockReset();

  runOrchestratorMock.mockResolvedValue({
    output: [
      "TITLE: Generated GTA 6 Idea",
      "DESCRIPTION: A generated content idea.",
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
});

describe("idea.service", () => {
  it("creates a manual idea and trims title and description", async () => {
    const idea =
      await createIdeaService({
        userId: userAId,
        projectId: projectAId,
        researchId: null,
        title: "  Manual Idea  ",
        description:
          "  Manual description  ",
        type: "other",
      });

    expect(idea.title).toBe(
      "Manual Idea"
    );

    expect(idea.description).toBe(
      "Manual description"
    );

    expect(idea.status).toBe(
      "draft"
    );
  });

  it("rejects manual idea creation with an empty title", async () => {
    await expect(
      createIdeaService({
        userId: userAId,
        projectId: projectAId,
        researchId: null,
        title: "   ",
        description:
          "Valid description",
        type: "other",
      })
    ).rejects.toThrow(
      "Idea title is required."
    );
  });

  it("rejects manual idea creation with an empty description", async () => {
    await expect(
      createIdeaService({
        userId: userAId,
        projectId: projectAId,
        researchId: null,
        title: "Valid title",
        description: "   ",
        type: "other",
      })
    ).rejects.toThrow(
      "Idea description is required."
    );
  });

  it("generates an idea without research context", async () => {
    const idea =
      await generateIdeaService({
        userId: userAId,
        projectId: projectAId,
        researchId: null,
        prompt:
          "Create a GTA 6 vehicle showcase idea.",
        type: "other",
      });

    expect(idea.title).toBe(
      "Generated GTA 6 Idea"
    );

    expect(idea.description).toBe(
      "A generated content idea."
    );

    expect(idea.status).toBe(
      "generated"
    );

    expect(idea.researchId).toBeNull();

    expect(
      runOrchestratorMock
    ).toHaveBeenCalledWith({
      type: "idea_generation",
      input:
        "Create a GTA 6 vehicle showcase idea.",
      contextualInput: undefined,
      projectId: projectAId,
      useRag: true,
      topK: 5,
    });
  });

  it("generates an idea using completed research as context", async () => {
    const idea =
      await generateIdeaService({
        userId: userAId,
        projectId: projectAId,
        researchId:
          completedResearchId,
        prompt:
          "Create an idea from this research.",
        type: "other",
      });

    expect(idea.researchId).toBe(
      completedResearchId
    );

    expect(idea.status).toBe(
      "generated"
    );

    expect(
      runOrchestratorMock
    ).toHaveBeenCalledWith({
      type: "idea_generation",
      input:
        "Create an idea from this research.",
      contextualInput:
        "Confirmed GTA 6 research context.",
      projectId: projectAId,
      useRag: true,
      topK: 5,
    });
  });

  it("rejects generation when selected research is not completed", async () => {
    await expect(
      generateIdeaService({
        userId: userAId,
        projectId: projectAId,
        researchId:
          pendingResearchId,
        prompt:
          "Generate from pending research.",
        type: "other",
      })
    ).rejects.toThrow(
      "Selected research is not completed."
    );

    expect(
      runOrchestratorMock
    ).not.toHaveBeenCalled();
  });

  it("rejects research that belongs to another project", async () => {
    await expect(
      generateIdeaService({
        userId: userAId,
        projectId: projectAId,
        researchId:
          otherProjectResearchId,
        prompt:
          "Use research from another project.",
        type: "other",
      })
    ).rejects.toThrow(
      "Research does not belong to this project."
    );

    expect(
      runOrchestratorMock
    ).not.toHaveBeenCalled();
  });

  it("rejects research that does not belong to the user", async () => {
    const userBResearch =
      await createResearch({
        userId: userBId,
        projectId: projectBId,
        query: "User B research",
      });

    await updateResearchResult({
      id: userBResearch.id,
      userId: userBId,
      result: "User B private context.",
      status: "completed",
    });

    await expect(
      generateIdeaService({
        userId: userAId,
        projectId: projectAId,
        researchId:
          userBResearch.id,
        prompt:
          "Try private research.",
        type: "other",
      })
    ).rejects.toThrow(
      "Research not found."
    );

    expect(
      runOrchestratorMock
    ).not.toHaveBeenCalled();
  });

  it("rejects generated output with an invalid format", async () => {
    runOrchestratorMock.mockResolvedValueOnce({
      output:
        "This output does not follow the expected format.",
      contextUsed: [],
      metadata: {
        model: "test-model",
        ragUsed: true,
        retrievedContexts: 0,
      },
    });

    await expect(
      generateIdeaService({
        userId: userAId,
        projectId: projectAId,
        researchId: null,
        prompt:
          "Generate malformed output.",
        type: "other",
      })
    ).rejects.toThrow(
      "Generated idea has an invalid format."
    );
  });

  it("removes CONTEXT content from the generated description", async () => {
    runOrchestratorMock.mockResolvedValueOnce({
      output: [
        "TITLE: Context Parsing Test",
        "DESCRIPTION: Keep this description.",
        "CONTEXT: Do not persist this section.",
      ].join("\n"),
      contextUsed: [],
      metadata: {
        model: "test-model",
        ragUsed: true,
        retrievedContexts: 0,
      },
    });

    const idea =
      await generateIdeaService({
        userId: userAId,
        projectId: projectAId,
        researchId: null,
        prompt: "Test parsing.",
        type: "other",
      });

    expect(idea.title).toBe(
      "Context Parsing Test"
    );

    expect(idea.description).toBe(
      "Keep this description."
    );

    expect(
      idea.description
    ).not.toContain("CONTEXT");
  });

  it("retrieves an owned idea by id", async () => {
    const idea =
      await createIdeaService({
        userId: userAId,
        projectId: projectAId,
        researchId: null,
        title: "Get By Id Idea",
        description:
          "Get by id description",
        type: "other",
      });

    const found =
      await getIdeaById(
        idea.id,
        userAId
      );

    expect(found).not.toBeNull();

    expect(found?.id).toBe(
      idea.id
    );
  });

  it("does not expose an idea to another user", async () => {
    const idea =
      await createIdeaService({
        userId: userAId,
        projectId: projectAId,
        researchId: null,
        title: "Private Service Idea",
        description:
          "Private description",
        type: "other",
      });

    const found =
      await getIdeaById(
        idea.id,
        userBId
      );

    expect(found).toBeNull();
  });

  it("lists ideas only for the project and user", async () => {
    const idea =
      await createIdeaService({
        userId: userAId,
        projectId: projectAId,
        researchId: null,
        title: "List Service Idea",
        description:
          "List description",
        type: "other",
      });

    const ideas =
      await getIdeasByProjectId(
        projectAId,
        userAId
      );

    expect(
      ideas.some(
        (item) =>
          item.id === idea.id
      )
    ).toBe(true);

    const unauthorized =
      await getIdeasByProjectId(
        projectAId,
        userBId
      );

    expect(unauthorized).toEqual([]);
  });

  it("updates an idea and trims editable text fields", async () => {
    const idea =
      await createIdeaService({
        userId: userAId,
        projectId: projectAId,
        researchId: null,
        title: "Before Update",
        description:
          "Before description",
        type: "other",
      });

    const updated =
      await updateIdeaService({
        id: idea.id,
        userId: userAId,
        title: "  After Update  ",
        description:
          "  After description  ",
        status: "generated",
      });

    expect(updated.title).toBe(
      "After Update"
    );

    expect(updated.description).toBe(
      "After description"
    );

    expect(updated.status).toBe(
      "generated"
    );
  });

  it("rejects an empty title during update", async () => {
    const idea =
      await createIdeaService({
        userId: userAId,
        projectId: projectAId,
        researchId: null,
        title: "Valid Idea",
        description:
          "Valid description",
        type: "other",
      });

    await expect(
      updateIdeaService({
        id: idea.id,
        userId: userAId,
        title: "   ",
      })
    ).rejects.toThrow(
      "Idea title cannot be empty."
    );
  });

  it("deletes an owned idea", async () => {
    const idea =
      await createIdeaService({
        userId: userAId,
        projectId: projectAId,
        researchId: null,
        title: "Delete Service Idea",
        description:
          "Delete description",
        type: "other",
      });

    await deleteIdeaService(
      idea.id,
      userAId
    );

    const found =
      await findIdeaById(
        idea.id,
        userAId
      );

    expect(found).toBeNull();
  });

  it("does not allow another user to delete the idea", async () => {
    const idea =
      await createIdeaService({
        userId: userAId,
        projectId: projectAId,
        researchId: null,
        title:
          "Protected Service Delete",
        description:
          "Protected description",
        type: "other",
      });

    await expect(
      deleteIdeaService(
        idea.id,
        userBId
      )
    ).rejects.toThrow(
      "Idea not found."
    );

    const stillExists =
      await getIdeaById(
        idea.id,
        userAId
      );

    expect(
      stillExists
    ).not.toBeNull();
  });
});