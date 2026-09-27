// services/ingestion/article-content.ts

import * as cheerio from "cheerio";

import {
  sources,
  legacyHtmlExtractors,
  type ExtractionConfig,
} from "./sources.js";

import {
  normalizeText,
} from "./normalize-text.js";

const ARTICLE_FETCH_TIMEOUT_MS =
  10_000;

function getExtractionForUrl(
  url: string
): ExtractionConfig {
  const hostname =
    new URL(url).hostname;

  const config = [
    ...sources.map(
      (source) =>
        source.extraction
    ),
    ...legacyHtmlExtractors,
  ].find(
    (extraction) =>
      extraction?.hosts?.some(
        (host) =>
          hostname === host ||
          (
            extraction.includeSubdomains &&
            hostname.endsWith(
              "." + host
            )
          )
      )
  );

  if (
    config?.contentSelector
  ) {
    return config;
  }

  throw new Error(
    `Nenhum extrator configurado para o domínio: ${hostname}`
  );
}

export async function extractArticleContent(
  url: string,
  extraction?: ExtractionConfig,
): Promise<string> {
  let response: Response;

  try {
    response =
      await fetch(
        url,
        {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/152.0.0.0 Safari/537.36",

            Accept:
              "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",

            "Accept-Language":
              "en-US,en;q=0.9",

            "Cache-Control":
              "no-cache",
          },

          signal:
            AbortSignal.timeout(
              ARTICLE_FETCH_TIMEOUT_MS
            ),
        }
      );
  } catch (error) {
    if (
      error instanceof Error &&
      error.name ===
        "TimeoutError"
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

  const html =
    await response.text();

  const $ =
    cheerio.load(html);

  /*
   * Elementos estruturais genéricos que não
   * devem fazer parte do corpo editorial.
   *
   * Mantém o comportamento anterior.
   */
  $(
    "script, style, nav, footer, header, aside"
  ).remove();

  /*
   * Quando a configuração é fornecida pelo
   * pipeline, ela tem precedência.
   *
   * Callers legados que passam somente a URL
   * continuam resolvendo a configuração pelo
   * domínio.
   */
  const effectiveExtraction =
    extraction ??
    getExtractionForUrl(
      response.url || url
    );

  const selector =
    effectiveExtraction
      .contentSelector;

  if (!selector) {
    throw new Error(
      `Nenhum contentSelector configurado para ${url}`
    );
  }

  const roots =
    $(selector);

  if (roots.length === 0) {
    throw new Error(
      `Nenhum elemento encontrado usando o seletor "${selector}" para ${url}`
    );
  }

  /*
   * Limpeza HTML configurável por fonte.
   *
   * Cada seletor é aplicado somente dentro
   * do container editorial selecionado.
   *
   * Isso evita regras hardcoded como
   * source.id === "pcgamer" e impede que
   * elementos semelhantes em outras áreas da
   * página sejam removidos desnecessariamente.
   */
  for (
    const removeSelector of
    effectiveExtraction
      .removeSelectors ?? []
  ) {
    const trimmed =
      removeSelector.trim();

    if (!trimmed) {
      continue;
    }

    roots
      .find(trimmed)
      .remove();
  }

  const paragraphs =
    roots
      .map(
        (_, element) =>
          $(element)
            .text()
            .trim()
      )
      .get()
      .filter(
        (text) =>
          text.length > 0
      );

  const content =
    paragraphs.join(
      "\n\n"
    );

  if (!content.trim()) {
    throw new Error(
      `Nenhum conteúdo extraído usando o seletor "${selector}" para ${url}`
    );
  }

  return normalizeText(
    content
  );
}