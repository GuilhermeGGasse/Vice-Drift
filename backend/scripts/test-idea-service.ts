import "dotenv/config";

import {
  createIdeaService,
  deleteIdeaService,
  generateIdeaService,
  getIdeaById,
  getIdeasByProjectId,
  updateIdeaService,
} from "../domains/ideas/idea.service.js";

import {
  createProject,
  deleteProject,
} from "../domains/projects/project.repository.js";

const TEST_USER_ID = "1";

async function main() {
  // 1. Cria projeto temporário
  const project = await createProject({
    userId: TEST_USER_ID,
    name: "Idea Service Test Project",
  });

  console.log("Projeto de teste criado:");
  console.log(project);

  try {
    // 2. Testa criação manual
    const manualIdea = await createIdeaService({
      userId: TEST_USER_ID,
      projectId: project.id,
      title: "Vehicle customization showcase",
      description:
        "Show different customization possibilities for vehicles in GTA 6.",
      type: "showcase",
    });

    console.log("\nIdeia manual criada:");
    console.log(manualIdea);

    // 3. Testa busca por ID
    const foundIdea = await getIdeaById(
      manualIdea.id,
      TEST_USER_ID
    );

    console.log("\nIdeia encontrada:");
    console.log(foundIdea);

    // 4. Testa atualização parcial
    const updatedIdea = await updateIdeaService({
      id: manualIdea.id,
      userId: TEST_USER_ID,
      status: "saved",
      title: "GTA 6 Vehicle Customization Showcase",
    });

    console.log("\nIdeia manual atualizada:");
    console.log(updatedIdea);

    // 5. Testa geração com IA + RAG
    const generatedIdea =
      await generateIdeaService({
        userId: TEST_USER_ID,
        projectId: project.id,
        prompt:
          "Generate a content idea about different ways a player could steal a car in GTA 6.",
        type: "action",
      });

    console.log("\nIdeia gerada pela IA:");
    console.log(generatedIdea);

    // 6. Lista todas as ideias do projeto
    const projectIdeas =
      await getIdeasByProjectId(
        project.id,
        TEST_USER_ID
      );

    console.log("\nIdeias do projeto:");
    console.log(projectIdeas);

    // 7. Remove explicitamente as ideias
    await deleteIdeaService(
      manualIdea.id,
      TEST_USER_ID
    );

    await deleteIdeaService(
      generatedIdea.id,
      TEST_USER_ID
    );

    console.log("\nIdeias de teste deletadas.");

    // 8. Confirma exclusão
    const deletedManualIdea =
      await getIdeaById(
        manualIdea.id,
        TEST_USER_ID
      );

    const deletedGeneratedIdea =
      await getIdeaById(
        generatedIdea.id,
        TEST_USER_ID
      );

    console.log(
      "\nBusca da ideia manual após exclusão:",
      deletedManualIdea
    );

    console.log(
      "Busca da ideia gerada após exclusão:",
      deletedGeneratedIdea
    );
  } finally {
    // Remove o projeto mesmo se alguma etapa do teste falhar.
    // ON DELETE CASCADE limpa eventuais ideias restantes.
    await deleteProject(
      project.id,
      TEST_USER_ID
    );

    console.log("\nProjeto de teste deletado.");
  }
}

main().catch((error) => {
  console.error(
    "Erro no teste do idea service:",
    error
  );

  process.exitCode = 1;
});