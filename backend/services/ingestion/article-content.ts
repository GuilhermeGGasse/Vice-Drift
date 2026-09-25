// services/ingestion/article-content.ts

import * as cheerio from "cheerio";

import { normalizeText } from "./normalize-text.js";

const ARTICLE_FETCH_TIMEOUT_MS = 10_000;

function getSelectorForUrl(url: string): string {
  const hostname = new URL(url).hostname;

  if (hostname === "ign.com" || hostname.endsWith(".ign.com")) {
    return ".article-content p";
  }

  if (hostname === "gamespot.com" || hostname.endsWith(".gamespot.com")) {
    return ".entry-content p";
  }

  throw new Error(
    `Nenhum extrator configurado para o domínio: ${hostname}`
  );
}

export async function extractArticleContent(
  url: string
): Promise<string> {
  let response: Response;

  try {
    response = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/152.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Cache-Control": "no-cache",
      },
      signal: AbortSignal.timeout(
        ARTICLE_FETCH_TIMEOUT_MS
      ),
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.name === "TimeoutError"
    ) {
      throw new Error(
        `Timeout ao buscar artigo após ${ARTICLE_FETCH_TIMEOUT_MS} ms: ${url}`
      );
    }

    throw error;
  }

  if (!response.ok) {
    throw new Error(
      `Falha ao buscar artigo: ${response.status} ${response.statusText}`
    );
  }

  const html = await response.text();

  const $ = cheerio.load(html);

  $("script, style, nav, footer, header, aside").remove();

  const selector = getSelectorForUrl(response.url || url);

  const paragraphs = $(selector)
    .map((_, element) =>
      $(element).text().trim()
    )
    .get()
    .filter((text) => text.length > 0);

  const content = paragraphs.join("\n\n");

  if (!content.trim()) {
    throw new Error(
      `Nenhum conteúdo extraído usando o seletor "${selector}" para ${url}`
    );
  }

  return normalizeText(content);
}
