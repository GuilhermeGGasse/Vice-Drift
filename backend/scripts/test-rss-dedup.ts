import { checkGta6Relevance } from "../services/ingestion/relevance.js";
import { embeddingUrlExists } from "../services/ingestion/db.js";

async function main() {
  const sample = {
    title: "GTA 6 NPCs Will Notice If You’re Carrying A Weapon In Public",
    summary: "New details about Grand Theft Auto VI.",
    url: "https://www.gamespot.com/articles/gta-6-npcs-will-notice-if-youre-carrying-a-weapon-in-public/",
  };

  const relevance = checkGta6Relevance(
    sample.title,
    sample.summary
  );

  console.log("Relevante:", relevance.relevant);
  console.log("Motivo:", relevance.reason);

  if (!relevance.relevant) {
    console.log("Item descartado por relevância.");
    return;
  }

  const alreadyExists = await embeddingUrlExists(
    sample.url
  );

  console.log("Já existe no banco:", alreadyExists);

  if (alreadyExists) {
    console.log("Item descartado como duplicado.");
    return;
  }

  console.log("Item seria aceito para ingestão.");
}

main().catch((error) => {
  console.error("Erro no teste:", error);
  process.exit(1);
});