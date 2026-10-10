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

const IDEA_PROMPT =
  "Create a GTA 6 content idea about how the police respond to vehicle theft. Use the available evidence to establish the subject and develop an engaging approach for content creators.";

async function main(): Promise<void> {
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

    // 5. Testa geração com IA + RAG — SHORT
    const generatedShortIdea = await generateIdeaService({
      userId: TEST_USER_ID,
      projectId: project.id,
      prompt: IDEA_PROMPT,
      type: "informative",
      format: "short",
    });

    console.log("\n" + "=".repeat(100));
    console.log("GERAÇÃO COM IA + RAG — SHORT");
    console.log("=".repeat(100));
    console.log(generatedShortIdea);

    // 6. Testa geração com IA + RAG — LONG
    const generatedLongIdea = await generateIdeaService({
      userId: TEST_USER_ID,
      projectId: project.id,
      prompt: IDEA_PROMPT,
      type: "informative",
      format: "long",
    });

    console.log("\n" + "=".repeat(100));
    console.log("GERAÇÃO COM IA + RAG — LONG");
    console.log("=".repeat(100));
    console.log(generatedLongIdea);

    // 7. Testa geração com IA + RAG — SEM FORMATO
    const generatedNoFormatIdea = await generateIdeaService({
      userId: TEST_USER_ID,
      projectId: project.id,
      prompt: IDEA_PROMPT,
      type: "informative",
    });

    console.log("\n" + "=".repeat(100));
    console.log("GERAÇÃO COM IA + RAG — SEM FORMATO");
    console.log("=".repeat(100));
    console.log(generatedNoFormatIdea);

    // 8. Lista todas as ideias do projeto
    const projectIdeas = await getIdeasByProjectId(
      project.id,
      TEST_USER_ID
    );

    console.log("\n" + "=".repeat(100));
    console.log("IDEIAS DO PROJETO");
    console.log("=".repeat(100));
    console.log(projectIdeas);

    // 9. Remove explicitamente as ideias
    await deleteIdeaService(
      manualIdea.id,
      TEST_USER_ID
    );

    await deleteIdeaService(
      generatedShortIdea.id,
      TEST_USER_ID
    );

    await deleteIdeaService(
      generatedLongIdea.id,
      TEST_USER_ID
    );

    await deleteIdeaService(
      generatedNoFormatIdea.id,
      TEST_USER_ID
    );

    console.log("\nIdeias de teste deletadas.");

    // 10. Confirma exclusão
    const deletedManualIdea = await getIdeaById(
      manualIdea.id,
      TEST_USER_ID
    );

    const deletedShortIdea = await getIdeaById(
      generatedShortIdea.id,
      TEST_USER_ID
    );

    const deletedLongIdea = await getIdeaById(
      generatedLongIdea.id,
      TEST_USER_ID
    );

    const deletedNoFormatIdea = await getIdeaById(
      generatedNoFormatIdea.id,
      TEST_USER_ID
    );

    console.log(
      "\nBusca da ideia manual após exclusão:",
      deletedManualIdea
    );

    console.log(
      "Busca da ideia SHORT após exclusão:",
      deletedShortIdea
    );

    console.log(
      "Busca da ideia LONG após exclusão:",
      deletedLongIdea
    );

    console.log(
      "Busca da ideia SEM FORMATO após exclusão:",
      deletedNoFormatIdea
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