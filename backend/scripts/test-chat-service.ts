import "dotenv/config";

import { chatService } from "../domains/chat/chat.service.js";

const TEST_USER_ID = "1";

async function main() {
  // 1. Pergunta factual suportada pelo corpus
  const factualResponse = await chatService({
    userId: TEST_USER_ID,
    message:
      "How can players steal cars in GTA 6?",
  });

  console.log("\nResposta factual:");
  console.log(factualResponse);

  // 2. Pergunta fora do domínio
  try {
    await chatService({
      userId: TEST_USER_ID,
      message:
        "Explain PostgreSQL logical replication in detail.",
    });

    console.log(
      "\nERRO: pergunta fora do domínio deveria ter sido rejeitada."
    );
  } catch (error) {
    console.log("\nTeste de domínio:");

    if (error instanceof Error) {
      console.log(error.message);
    } else {
      console.log(error);
    }
  }

  // 3. Mensagem vazia
  try {
    await chatService({
      userId: TEST_USER_ID,
      message: "   ",
    });

    console.log(
      "\nERRO: mensagem vazia deveria ter falhado."
    );
  } catch (error) {
    console.log("\nTeste de mensagem vazia:");

    if (error instanceof Error) {
      console.log(error.message);
    } else {
      console.log(error);
    }
  }

  // 4. Mensagem acima do limite
  try {
    await chatService({
      userId: TEST_USER_ID,
      message: "a".repeat(4001),
    });

    console.log(
      "\nERRO: mensagem longa deveria ter falhado."
    );
  } catch (error) {
    console.log("\nTeste de limite de caracteres:");

    if (error instanceof Error) {
      console.log(error.message);
    } else {
      console.log(error);
    }
  }

  // 5. Testa persistência + contexto conversacional
  const firstResponse = await chatService({
    userId: TEST_USER_ID,
    message:
      "How many protagonists are in GTA 6?",
  });

  console.log("\nPrimeira resposta contextual:");
  console.log(firstResponse);

  const contextualResponse = await chatService({
    userId: TEST_USER_ID,
    conversationId:
      firstResponse.conversationId,
    message:
      "And what are their names?",
  });

  console.log("\nResposta contextual:");
  console.log(contextualResponse);

  if (
    contextualResponse.conversationId !==
    firstResponse.conversationId
  ) {
    throw new Error(
      "Conversation ID changed between messages."
    );
  }

  console.log(
    "\nPersistência conversacional validada."
  );
}

main().catch((error) => {
  console.error(
    "Erro no teste do chat service:",
    error
  );

  process.exitCode = 1;
});