import { rssSources } from "../services/ingestion/sources.js";
import { collectRssItems } from "../services/ingestion/rss.js";

async function main() {
  const fakeSource = {
    id: "test-broken-source",
    sourceTier: "low" as const,
    name: "Fonte RSS Quebrada",
    feedUrl: "http://127.0.0.1:1/feed.xml",
    language: "en-US",
    defaultStatus: "verified" as const,
  };

  // Coloca a fonte quebrada antes das fontes reais.
  rssSources.unshift(fakeSource);

  try {
    console.log(
      "Iniciando teste de isolamento de falha RSS..."
    );

    const items = await collectRssItems();

    console.log(
      "\nColeta terminou normalmente."
    );

    console.log(
      "Itens aceitos encontrados:",
      items.length
    );

    console.log(
      "\nTESTE PASSOU: uma fonte quebrada não interrompeu collectRssItems()."
    );
  } catch (error) {
    console.error(
      "\nTESTE FALHOU: collectRssItems() propagou o erro."
    );

    console.error(error);

    process.exitCode = 1;
  } finally {
    // Remove apenas a fonte artificial da memória.
    const index = rssSources.findIndex(
      (source) =>
        source.id === "test-broken-source"
    );

    if (index !== -1) {
      rssSources.splice(index, 1);
    }
  }
}

main();