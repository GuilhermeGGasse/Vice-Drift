import "dotenv/config";

import {
  createProject,
  deleteProject,
  findProjectById,
  updateProject,
} from "../domains/projects/project.repository.js";

const TEST_USER_ID = "1";

async function main() {
  let projectId: string | null = null;

  try {
    // 1. Cria projeto
    const createdProject = await createProject({
      userId: TEST_USER_ID,
      name: "Project Repository Test",
    });

    projectId = createdProject.id;

    console.log("Projeto criado:");
    console.log(createdProject);

    // 2. Busca projeto pelo ID
    const foundProject = await findProjectById(
      createdProject.id,
      TEST_USER_ID
    );

    console.log("\nProjeto encontrado:");
    console.log(foundProject);

    // 3. Atualiza projeto
    const updatedProject = await updateProject({
      id: createdProject.id,
      userId: TEST_USER_ID,
      name: "Project Repository Test Updated",
    });

    console.log("\nProjeto atualizado:");
    console.log(updatedProject);

    // 4. Exclui projeto explicitamente
    await deleteProject(
      createdProject.id,
      TEST_USER_ID
    );

    projectId = null;

    console.log("\nProjeto deletado.");

    // 5. Confirma exclusão
    const deletedProject = await findProjectById(
      createdProject.id,
      TEST_USER_ID
    );

    console.log("\nBusca após exclusão:");
    console.log(deletedProject);
  } finally {
    // Limpeza de segurança caso alguma etapa anterior falhe.
    if (projectId) {
      await deleteProject(
        projectId,
        TEST_USER_ID
      );

      console.log(
        "\nProjeto de teste removido pelo cleanup."
      );
    }
  }
}

main().catch((error) => {
  console.error(
    "Erro no teste do project repository:",
    error
  );

  process.exitCode = 1;
});