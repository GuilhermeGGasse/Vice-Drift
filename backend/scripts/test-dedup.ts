import { embeddingUrlExists } from "../services/ingestion/db.js";

async function main() {
  const existingUrl =
    "https://www.gamespot.com/articles/gta-6-npcs-will-notice-if-youre-carrying-a-weapon-in-public/";

  const newUrl =
    "https://www.ign.com/articles/example-gta-6-new-article";

  console.log(
    "URL existente:",
    await embeddingUrlExists(existingUrl)
  );

  console.log(
    "URL nova:",
    await embeddingUrlExists(newUrl)
  );
}

main().catch((error) => {
  console.error("Erro no teste de deduplicação:", error);
  process.exit(1);
});