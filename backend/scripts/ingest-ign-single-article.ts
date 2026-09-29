import { sources } from "../services/ingestion/sources.js";
import { ingestManualUrl } from "../services/ingestion/discovery-ingestion.js";

async function main() {
  const targetUrl = "https://www.ign.com/articles/gta-6-has-an-advanced-weather-system-but-how-will-it-work";
  
  // Localiza a fonte IGN configurada no sources.ts
  const source = sources.find((s) => s.id === "ign");

  if (!source) {
    console.error("Fonte 'ign' não encontrada em sources.ts.");
    process.exit(1);
  }

  console.log(`Iniciando ingestão manual pontual para a IGN: ${targetUrl}`);

  // Executa a ingestão manual com write ativado (dryRun: false)
  const result = await ingestManualUrl(source, targetUrl, {
    dryRun: false,
    preview: false,
  });

  console.log("Resultado da ingestão pontual:", JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error("Erro na execução:", err);
  process.exit(1);
});