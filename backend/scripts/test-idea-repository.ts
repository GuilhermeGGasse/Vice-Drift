import "dotenv/config";

import {
  createIdea,
  deleteIdea,
  findIdeaById,
  findIdeasByProjectId,
  updateIdea,
} from "../domains/ideas/idea.repository.js";

import {
  createProject,
  deleteProject,
} from "../domains/projects/project.repository.js";

const TEST_USER_ID = "1";

async function main() {
  let projectId: string | null = null;
  let ideaId: string | null = null;

  try {
    // 1. Cria um projeto temporário para o teste
    const project = await createProject({
      userId: TEST_USER_ID,
      name: "Idea Repository Test Project",
    });

    projectId = project.id;

    console.log("Projeto de teste criado:");
    console.log(project);

    // 2. Cria uma ideia
    const createdIdea = await createIdea({
      userId: TEST_USER_ID,
      projectId: project.id,
      title: "Police escape mechanics",
      description:
        "Create content exploring different ways players may escape police encounters in GTA 6.",
      type: "action",
    });

    ideaId = createdIdea.id;

    console.log("\nIdeia criada:");
    console.log(createdIdea);

    // 3. Busca a ideia pelo ID
    const foundIdea = await findIdeaById(
      createdIdea.id,
      TEST_USER_ID
    );

    console.log("\nIdeia encontrada:");
    console.log(foundIdea);

    // 4. Lista as ideias do projeto
    const projectIdeas = await findIdeasByProjectId(
      project.id,
      TEST_USER_ID
    );

    console.log("\nIdeias do projeto:");
    console.log(projectIdeas);

    // 5. Atualiza parcialmente a ideia
    const updatedIdea = await updateIdea({
      id: createdIdea.id,
      userId: TEST_USER_ID,
      title: "Advanced police escape mechanics",
      status: "saved",
    });

    console.log("\nIdeia atualizada:");
    console.log(updatedIdea);

    // 6. Exclui a ideia
    await deleteIdea(
      createdIdea.id,
      TEST_USER_ID
    );

    ideaId = null;

    console.log("\nIdeia deletada.");

    // 7. Confirma a exclusão
    const deletedIdea = await findIdeaById(
      createdIdea.id,
      TEST_USER_ID
    );

    console.log("\nBusca após exclusão:");
    console.log(deletedIdea);

    // 8. Remove o projeto temporário
    await deleteProject(
      project.id,
      TEST_USER_ID
    );

    projectId = null;

    console.log("\nProjeto de teste deletado.");
  } finally {
    if (ideaId) {
      await deleteIdea(
        ideaId,
        TEST_USER_ID
      );

      console.log(
        "\nIdeia de teste removida pelo cleanup."
      );
    }

    if (projectId) {
      await deleteProject(
        projectId,
        TEST_USER_ID
      );

      console.log(
        "Projeto de teste removido pelo cleanup."
      );
    }
  }
}

main().catch((error) => {
  console.error(
    "Erro no teste do idea repository:",
    error
  );

  process.exitCode = 1;
});