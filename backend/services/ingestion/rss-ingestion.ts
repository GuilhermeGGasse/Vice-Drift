import { collectRssItems } from "./rss.js";
import { prepareRssArticle } from "./rss-article.js";
import { ingestArticle } from "./ingest-article.js";
import { embeddingUrlExists } from "./db.js";
import { updateIngestionStatus } from "./ingestion-registry.js";

export async function runRssIngestion(): Promise<void> {
  const items = await collectRssItems();

  console.log(
    `\nItens RSS aceitos encontrados: ${items.length}`
  );

  for (const item of items) {
    const startedAt = Date.now();

    try {
      console.log(
        `\nIniciando processamento: ${item.title}`
      );

      // Compatibilidade com o corpus anterior ao registry.
      if (await embeddingUrlExists(item.url)) {
        console.log(
          `Já existente nos embeddings: ${item.title}`
        );

        await updateIngestionStatus(
          item.url,
          "processed",
          {
            reason: "already-present-in-embeddings",
          }
        );

        console.log(
          `Finalizado em ${formatDuration(startedAt)}: ${item.title}`
        );

        continue;
      }

      // Uma tentativa real de processamento começa aqui.
      await updateIngestionStatus(
        item.url,
        "accepted",
        {
          incrementAttempts: true,
        }
      );

      console.log(
        `Preparando artigo: ${item.title}`
      );

      const article =
        await prepareRssArticle(item);

      await ingestArticle(article);

      await updateIngestionStatus(
        item.url,
        "processed"
      );

      console.log(
        `Processado com sucesso em ${formatDuration(startedAt)}: ${item.title}`
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : String(error);

      await updateIngestionStatus(
        item.url,
        "failed",
        {
          lastError: message,
        }
      );

      console.error(
        `Falha após ${formatDuration(startedAt)}: ${item.title}`
      );

      console.error(
        `Motivo: ${message}`
      );
    } finally {
      await sleep(2000);
    }
  }

  console.log(
    "\nIngestão RSS concluída."
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise(
    (resolve) => setTimeout(resolve, ms)
  );
}

function formatDuration(
  startedAt: number
): string {
  const elapsedMs =
    Date.now() - startedAt;

  return `${elapsedMs} ms`;
}