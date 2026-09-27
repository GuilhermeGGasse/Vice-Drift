import { runHybridIngestion, ingestManualUrl } from "../services/ingestion/discovery-ingestion.js";
import { sources } from "../services/ingestion/sources.js";

async function main() {
  const args = process.argv.slice(2);
  let write = false;
  let preview = false;
  let sourceId: string | undefined;
  let url: string | undefined;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--write") write = true;
    else if (args[i] === "--preview") preview = true;
    else if (args[i] === "--source" && args[i + 1]) sourceId = args[++i];
    else if (args[i] === "--url" && args[i + 1]) url = args[++i];
    else throw new Error(`Argumento inválido: ${args[i]}`);
  }
  if (write && preview) throw new Error("--preview só pode ser usado em dry-run.");
  const selected = sourceId ? sources.filter((source) => source.id === sourceId) : sources;
  if (!selected.length) throw new Error("Nenhuma fonte configurada para essa seleção.");
  if (url && !sourceId) throw new Error("--url exige --source.");
  const result = url
    ? await ingestManualUrl(selected[0], url, { dryRun: !write, preview })
    : await runHybridIngestion({ sources: selected, dryRun: !write, preview });
  if (result.failed || ("discoveryFailures" in result && result.discoveryFailures)) process.exitCode = 1;
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
