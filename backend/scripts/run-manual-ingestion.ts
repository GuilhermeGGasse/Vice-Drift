// scripts/run-manual-ingestion.ts
import { ingestManualUrl } from "../services/ingestion/discovery-ingestion.js";
import { sources } from "../services/ingestion/sources.js";

async function main() {
  const targetUrl = process.argv[2];

  if (!targetUrl) {
    console.error("Erro: Forneça a URL do artigo como argumento.");
    console.error("Exemplo: npx tsx scripts/run-manual-ingestion.ts https://exame.com/pop/exemplo");
    process.exit(1);
  }

  const hostname = new URL(targetUrl).hostname.replace(/^www\./, "");
  const source = sources.find((s) => {
    const hostList = 
      s.crawl?.allowedHosts || 
      s.extraction?.hosts || 
      s.firecrawl?.allowedHosts || 
      [];
    return hostList.some((h) => h.includes(hostname) || hostname.includes(h));
  });

  if (!source) {
    console.error(`Erro: Nenhuma fonte configurada em sources.ts corresponde ao domínio: ${hostname}`);
    process.exit(1);
  }

  console.log(JSON.stringify({ event: "manual_ingestion_start", url: targetUrl, source: source.id }));

  try {
    const result = await ingestManualUrl(source, targetUrl, {
      dryRun: false,
      preview: false,
    });

    console.log(JSON.stringify({ event: "manual_ingestion_success", url: targetUrl, result }));
  } catch (error) {
    console.error(JSON.stringify({
      event: "manual_ingestion_error",
      url: targetUrl,
      error: error instanceof Error ? error.message : String(error),
    }));
    process.exit(1);
  }
}

main();