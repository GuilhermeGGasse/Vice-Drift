import FirecrawlApp from "@mendable/firecrawl-js";
import { env } from "../src/config/env.js";

async function main() {
  if (!env.FIRECRAWL_API_KEY) {
    console.error("Missing FIRECRAWL_API_KEY");
    process.exit(1);
  }

  const firecrawl = new FirecrawlApp({ apiKey: env.FIRECRAWL_API_KEY });

  console.log("Testando Firecrawl map em: https://www.eurogamer.net");

  try {
    const result = await firecrawl.map("https://www.eurogamer.net", {
      search: "Grand Theft Auto VI",
      limit: 10,
    });

    console.log("Resultado do mapeamento:", JSON.stringify(result, null, 2));
  } catch (error) {
    console.error("Erro capturado no teste do Firecrawl:", error);
  }
}

main();