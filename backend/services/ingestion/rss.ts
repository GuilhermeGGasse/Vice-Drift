import type { SourceTier } from "./epistemic-types.js";
import Parser from "rss-parser";

import { rssSources } from "./sources.js";
import { checkGta6Relevance } from "./relevance.js";
import { checkEditorialValue } from "./editorial-value.js";

import {
  registerIngestionItem,
  getIngestionItem,
  updateIngestionStatus,
  MAX_INGESTION_ATTEMPTS,
} from "./ingestion-registry.js";

const parser = new Parser();

export interface CollectedRssItem {
  source: string;
  sourceTier: SourceTier;
  title: string;
  url: string;
  publishedAt: string | null;
  summary: string;
  feedContent: string;
  language: string;
  status: "verified" | "rumor";
}

export async function collectRssItems(): Promise<
  CollectedRssItem[]
> {
  const collected: CollectedRssItem[] = [];

  for (const source of rssSources) {
    console.log(
      `\nColetando RSS: ${source.name}`
    );

    try {
      const feed =
        await parser.parseURL(
          source.feedUrl
        );

      let relevantCount = 0;
      let rejectedCount = 0;
      let alreadyKnownCount = 0;
      let retryLimitCount = 0;

      const before =
        collected.length;

      for (const item of feed.items) {
        if (
          !item.link ||
          !item.title
        ) {
          continue;
        }

        const url =
          item.link.trim();

        const summary = (
          item.contentSnippet ??
          item.content ??
          ""
        ).trim();

        const registryItem =
          await getIngestionItem(url);

        // Estados finais.
        if (
          registryItem?.status ===
            "processed" ||
          registryItem?.status ===
            "rejected"
        ) {
          alreadyKnownCount++;

          continue;
        }

        // Falhou vezes demais:
        // não tenta novamente.
        if (
          registryItem?.status ===
            "failed" &&
          registryItem.attempts >=
            MAX_INGESTION_ATTEMPTS
        ) {
          retryLimitCount++;

          continue;
        }

        // Primeira vez que vemos a URL.
        if (!registryItem) {
          await registerIngestionItem({
            source: source.id,
            url,
            title:
              item.title.trim(),
            publishedAt:
              item.isoDate ??
              item.pubDate ??
              null,
            status: "seen",
          });
        }

        const relevance =
          checkGta6Relevance(
            item.title,
            summary
          );

        if (!relevance.relevant) {
          rejectedCount++;

          await updateIngestionStatus(
            url,
            "rejected",
            {
              reason:
                `relevance:${relevance.reason}`,
            }
          );

          continue;
        }

        const editorial =
          checkEditorialValue(
            item.title,
            summary
          );

        if (!editorial.valuable) {
          rejectedCount++;

          await updateIngestionStatus(
            url,
            "rejected",
            {
              reason:
                `editorial:${editorial.reason}`,
            }
          );

          continue;
        }

        relevantCount++;

        await updateIngestionStatus(
          url,
          "accepted",
          {
            reason:
              `relevance:${relevance.reason};` +
              `editorial:${editorial.reason}`,
          }
        );

        collected.push({
          sourceTier: source.sourceTier,
          source: source.id,
          title:
            item.title.trim(),
          url,
          publishedAt:
            item.isoDate ??
            item.pubDate ??
            null,
          summary,
          feedContent:
            item.content ?? "",
          language:
            source.language,
          status:
            source.defaultStatus,
        });
      }

      const accepted =
        collected.length -
        before;

      console.log(
        `Itens encontrados no feed: ${feed.items.length}`
      );

      console.log(
        `Itens relevantes para GTA 6: ${relevantCount}`
      );

      console.log(
        `Itens rejeitados: ${rejectedCount}`
      );

      console.log(
        `Itens já registrados: ${alreadyKnownCount}`
      );

      console.log(
        `Itens no limite de tentativas: ${retryLimitCount}`
      );

      console.log(
        `Itens aceitos para processamento: ${accepted}`
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : String(error);

      console.error(
        `Falha ao coletar RSS de ${source.name}: ${message}`
      );

      // Continua para a próxima fonte.
      continue;
    }
  }

  return collected;
}