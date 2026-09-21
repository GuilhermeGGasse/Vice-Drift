import "dotenv/config";

import { generateEmbedding } from "../services/ingestion/embedding.js";
import { searchSimilarEmbeddings } from "../services/ingestion/db.js";

async function main() {
  const query =
    "How can players escape the police in GTA 6?";

  const queryEmbedding = await generateEmbedding(query);

  const results = await searchSimilarEmbeddings(
    queryEmbedding,
    5
  );

  console.log(`Query: "${query}"`);
  console.log("");

  for (const result of results) {
    console.log({
      id: result.id,
      sourceType: result.sourceType,
      content: result.content,
      metadata: result.metadata,
      distance: result.distance,
      similarity: 1 - result.distance,
    });
  }
}

main()
  .catch((error) => {
    console.error("Erro na busca:", error);
    process.exit(1);
  });