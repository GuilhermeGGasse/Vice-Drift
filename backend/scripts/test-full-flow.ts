
import "dotenv/config";

import {
  createProjectService,
  deleteProjectService,
} from "../domains/projects/project.service.js";

import {
  createAndProcessResearch,
} from "../domains/researchs/research.service.js";

import {
  generateIdeaService,
} from "../domains/ideas/idea.service.js";

import {
  generateScreenplayService,
} from "../domains/screenplays/screenplay.service.js";

const TEST_USER_ID = "261";

async function main() {
  const project = await createProjectService({
    userId: TEST_USER_ID,
    name: "Full Flow Test Project",
  });

  console.log("1. Projeto criado:");
  console.log(project);

  try {
    const research =
      await createAndProcessResearch({
        userId: TEST_USER_ID,
        projectId: project.id,
        query:
          "How do NPC awareness and police reactions work during criminal activity in GTA 6?",
      });

    console.log("\n2. Pesquisa concluída:");
    console.log(research);

    const idea =
      await generateIdeaService({
        userId: TEST_USER_ID,
        projectId: project.id,
        researchId: research.id,
        prompt:
          "Create a content idea based on this project's research about NPC awareness and police reactions in GTA 6.",
        type: "action",
      });

    console.log("\n3. Ideia gerada:");
    console.log(idea);

    const screenplay =
      await generateScreenplayService({
        userId: TEST_USER_ID,
        projectId: project.id,
        ideaId: idea.id,
        prompt: `
Create a short content screenplay based on this idea:

Title: ${idea.title}

Description: ${idea.description}
        `.trim(),
      });

    console.log("\n4. Screenplay gerado:");
    console.log(screenplay);

    console.log("\nFluxo completo concluído com sucesso.");

    console.log("\nVínculos:");
    console.log({
      projectId: project.id,
      researchProjectId: research.projectId,
      ideaProjectId: idea.projectId,
      ideaResearchId: idea.researchId,
      screenplayProjectId: screenplay.projectId,
      screenplayIdeaId: screenplay.ideaId,
    });
  } finally {
    await deleteProjectService(
      project.id,
      TEST_USER_ID
    );

    console.log("\nProjeto de teste deletado.");
  }
}

main().catch((error) => {
  console.error(
    "Erro no teste do fluxo completo:",
    error
  );

  process.exit(1);
});
