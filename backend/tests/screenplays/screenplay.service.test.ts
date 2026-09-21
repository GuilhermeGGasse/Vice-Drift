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
  createIdea,
} from "../../domains/ideas/idea.repository.js";

import {
  findScreenplayById,
} from "../../domains/screenplays/screenplay.repository.js";

import {
  createScreenplayService,
  deleteScreenplayService,
  generateScreenplayService,
  getScreenplayById,
  getScreenplaysByProjectId,
  updateScreenplayService,
} from "../../domains/screenplays/screenplay.service.js";

const cleanupPool = new Pool({
  connectionString: env.DATABASE_URL,
});

let userAId: string;
let userBId: string;

let projectAId: string;
let projectA2Id: string;
let projectBId: string;

let ideaAId: string;
let ideaA2Id: string;
let ideaBId: string;

beforeAll(async () => {
  const uniqueSuffix = Date.now();

  const userA = await createUser({
    email: `screenplay-service-a-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Screenplay Service Test A",
  });

  const userB = await createUser({
    email: `screenplay-service-b-${uniqueSuffix}@example.com`,
    passwordHash: "test-password-hash",
    name: "Screenplay Service Test B",
  });

  userAId = userA.id;
  userBId = userB.id;

  const projectA = await createProject({
    userId: userAId,
    name: "Screenplay Service Project A",
  });

  const projectA2 = await createProject({
    userId: userAId,
    name: "Screenplay Service Project A2",
  });

  const projectB = await createProject({
    userId: userBId,
    name: "Screenplay Service Project B",
  });

  projectAId = projectA.id;
  projectA2Id = projectA2.id;
  projectBId = projectB.id;

  const ideaA = await createIdea({
    userId: userAId,
    projectId: projectAId,
    researchId: null,
    title: "Primary Idea",
    description: "Primary idea description.",
    type: "other",
  });

  const ideaA2 = await createIdea({
    userId: userAId,
    projectId: projectA2Id,
    researchId: null,
    title: "Other Project Idea",
    description: "Idea from project A2.",
    type: "other",
  });

  const ideaB = await createIdea({
    userId: userBId,
    projectId: projectBId,
    researchId: null,
    title: "User B Idea",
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
      "TITLE: Generated GTA 6 Screenplay",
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
});

describe("screenplay.service", () => {
  it("creates a manual screenplay and trims title and content", async () => {
    const screenplay =
      await createScreenplayService({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "  Manual Screenplay  ",
        content: "  Manual content  ",
      });

    expect(screenplay.title).toBe(
      "Manual Screenplay"
    );

    expect(screenplay.content).toBe(
      "Manual content"
    );

    expect(screenplay.status).toBe(
      "draft"
    );
  });

  it("rejects manual screenplay creation with an empty title", async () => {
    await expect(
      createScreenplayService({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "   ",
        content: "Valid content",
      })
    ).rejects.toThrow(
      "Screenplay title is required."
    );
  });

  it("rejects manual screenplay creation with empty content", async () => {
    await expect(
      createScreenplayService({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Valid Title",
        content: "   ",
      })
    ).rejects.toThrow(
      "Screenplay content is required."
    );
  });

  it("generates a screenplay without idea context", async () => {
    const screenplay =
      await generateScreenplayService({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        prompt:
          "Create a GTA 6 screenplay scene.",
      });

    expect(screenplay.title).toBe(
      "Generated GTA 6 Screenplay"
    );

    expect(screenplay.content).toBe(
      [
        "INT. GARAGE - NIGHT",
        "Jason enters the garage.",
      ].join("\n")
    );

    expect(screenplay.status).toBe(
      "generated"
    );

    expect(screenplay.ideaId).toBeNull();

    expect(
      runOrchestratorMock
    ).toHaveBeenCalledWith({
      type: "screenplay_generation",
      input:
        "Create a GTA 6 screenplay scene.",
      contextualInput: undefined,
      projectId: projectAId,
      useRag: true,
      topK: 5,
    });
  });

  it("generates a screenplay using an owned idea as context", async () => {
    const screenplay =
      await generateScreenplayService({
        userId: userAId,
        projectId: projectAId,
        ideaId: ideaAId,
        prompt:
          "Turn this idea into a screenplay.",
      });

    expect(screenplay.ideaId).toBe(
      ideaAId
    );

    expect(screenplay.status).toBe(
      "generated"
    );

    expect(
      runOrchestratorMock
    ).toHaveBeenCalledWith({
      type: "screenplay_generation",
      input:
        "Turn this idea into a screenplay.",
      contextualInput: [
        "IDEA TITLE:",
        "",
        "Primary Idea",
        "",
        "IDEA DESCRIPTION:",
        "",
        "Primary idea description.",
      ].join("\n"),
      projectId: projectAId,
      useRag: true,
      topK: 5,
    });
  });

  it("rejects an idea that belongs to another project", async () => {
    await expect(
      generateScreenplayService({
        userId: userAId,
        projectId: projectAId,
        ideaId: ideaA2Id,
        prompt:
          "Use another project's idea.",
      })
    ).rejects.toThrow(
      "Idea does not belong to this project."
    );

    expect(
      runOrchestratorMock
    ).not.toHaveBeenCalled();
  });

  it("rejects an idea that belongs to another user", async () => {
    await expect(
      generateScreenplayService({
        userId: userAId,
        projectId: projectAId,
        ideaId: ideaBId,
        prompt:
          "Try to use another user's idea.",
      })
    ).rejects.toThrow(
      "Idea not found."
    );

    expect(
      runOrchestratorMock
    ).not.toHaveBeenCalled();
  });

  it("rejects generated output with an invalid format", async () => {
    runOrchestratorMock.mockResolvedValueOnce({
      output:
        "This output does not use TITLE and CONTENT.",
      contextUsed: [],
      metadata: {
        model: "test-model",
        ragUsed: true,
        retrievedContexts: 0,
      },
    });

    await expect(
      generateScreenplayService({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        prompt:
          "Generate invalid screenplay output.",
      })
    ).rejects.toThrow(
      "Generated screenplay has an invalid format."
    );
  });

  it("removes CONTEXT from generated screenplay content", async () => {
    runOrchestratorMock.mockResolvedValueOnce({
      output: [
        "TITLE: Context Parsing Test",
        "CONTENT: INT. STREET - DAY",
        "Lucia walks down the street.",
        "CONTEXT: This must not be persisted.",
      ].join("\n"),
      contextUsed: [],
      metadata: {
        model: "test-model",
        ragUsed: true,
        retrievedContexts: 0,
      },
    });

    const screenplay =
      await generateScreenplayService({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        prompt: "Test context parsing.",
      });

    expect(screenplay.title).toBe(
      "Context Parsing Test"
    );

    expect(
      screenplay.content
    ).not.toContain("CONTEXT");

    expect(
      screenplay.content
    ).toContain(
      "Lucia walks down the street."
    );
  });

  it("removes script tags from generated screenplay content", async () => {
    runOrchestratorMock.mockResolvedValueOnce({
      output: [
        "TITLE: Script Tag Test",
        "CONTENT: <script>",
        "INT. MOTEL - NIGHT",
        "Jason enters.",
        "</script>",
      ].join("\n"),
      contextUsed: [],
      metadata: {
        model: "test-model",
        ragUsed: true,
        retrievedContexts: 0,
      },
    });

    const screenplay =
      await generateScreenplayService({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        prompt:
          "Test script tag removal.",
      });

    expect(
      screenplay.content
    ).not.toContain("<script>");

    expect(
      screenplay.content
    ).not.toContain("</script>");

    expect(
      screenplay.content
    ).toContain(
      "INT. MOTEL - NIGHT"
    );
  });

  it("retrieves an owned screenplay by id", async () => {
    const screenplay =
      await createScreenplayService({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Get By Id Screenplay",
        content: "Get by id content",
      });

    const found =
      await getScreenplayById(
        screenplay.id,
        userAId
      );

    expect(found).not.toBeNull();

    expect(found?.id).toBe(
      screenplay.id
    );
  });

  it("does not expose a screenplay to another user", async () => {
    const screenplay =
      await createScreenplayService({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Private Screenplay",
        content: "Private content",
      });

    const found =
      await getScreenplayById(
        screenplay.id,
        userBId
      );

    expect(found).toBeNull();
  });

  it("lists screenplays only for the project and user", async () => {
    const screenplay =
      await createScreenplayService({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "List Screenplay",
        content: "List content",
      });

    const screenplays =
      await getScreenplaysByProjectId(
        projectAId,
        userAId
      );

    expect(
      screenplays.some(
        (item) =>
          item.id === screenplay.id
      )
    ).toBe(true);

    const unauthorized =
      await getScreenplaysByProjectId(
        projectAId,
        userBId
      );

    expect(unauthorized).toEqual([]);
  });

  it("updates a screenplay and trims editable text fields", async () => {
    const screenplay =
      await createScreenplayService({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Before Update",
        content: "Before content",
      });

    const updated =
      await updateScreenplayService({
        id: screenplay.id,
        userId: userAId,
        title: "  After Update  ",
        content: "  After content  ",
        status: "generated",
      });

    expect(updated.title).toBe(
      "After Update"
    );

    expect(updated.content).toBe(
      "After content"
    );

    expect(updated.status).toBe(
      "generated"
    );
  });

  it("rejects an empty title during update", async () => {
    const screenplay =
      await createScreenplayService({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Valid Screenplay",
        content: "Valid content",
      });

    await expect(
      updateScreenplayService({
        id: screenplay.id,
        userId: userAId,
        title: "   ",
      })
    ).rejects.toThrow(
      "Screenplay title cannot be empty."
    );
  });

  it("rejects empty content during update", async () => {
    const screenplay =
      await createScreenplayService({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Valid Content Screenplay",
        content: "Valid content",
      });

    await expect(
      updateScreenplayService({
        id: screenplay.id,
        userId: userAId,
        content: "   ",
      })
    ).rejects.toThrow(
      "Screenplay content cannot be empty."
    );
  });

  it("deletes an owned screenplay", async () => {
    const screenplay =
      await createScreenplayService({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Delete Screenplay",
        content: "Delete content",
      });

    await deleteScreenplayService(
      screenplay.id,
      userAId
    );

    const found =
      await findScreenplayById(
        screenplay.id,
        userAId
      );

    expect(found).toBeNull();
  });

  it("does not allow another user to delete the screenplay", async () => {
    const screenplay =
      await createScreenplayService({
        userId: userAId,
        projectId: projectAId,
        ideaId: null,
        title: "Protected Delete",
        content: "Protected content",
      });

    await expect(
      deleteScreenplayService(
        screenplay.id,
        userBId
      )
    ).rejects.toThrow(
      "Screenplay not found."
    );

    const stillExists =
      await getScreenplayById(
        screenplay.id,
        userAId
      );

    expect(
      stillExists
    ).not.toBeNull();
  });
});