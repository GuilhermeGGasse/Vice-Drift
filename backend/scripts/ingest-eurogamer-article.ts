import { sources } from "../services/ingestion/sources.js";
import { ingestManualUrl } from "../services/ingestion/discovery-ingestion.js";

async function main() {
  // Exemplo de URL de um dos artigos relevantes do Eurogamer que listamos
  const targetUrl = "https://www.eurogamer.net/gta-6-rockstar-games-mod-guidelines-restrictions";
  
  // Localiza a fonte 'eurogamer' configurada no sources.ts
  const source = sources.find((s) => s.id === "eurogamer");

  if (!source) {
    console.error("Fonte 'eurogamer' não encontrada em sources.ts.");
    process.exit(1);
  }

  console.log(`Iniciando ingestão manual pontual para o Eurogamer: ${targetUrl}`);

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