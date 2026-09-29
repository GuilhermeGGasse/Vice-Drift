import * as cheerio from "cheerio";
import { normalizeText } from "./normalize-text.js";
import type {
  ArticleCandidate,
  PublishedAtSource,
} from "./discovery-types.js";
import {
  prepareRssArticle,
  type PreparedArticle,
} from "./rss-article.js";
import {
  validateArticleContent,
} from "./article-validation.js";
import {
  prepareFirecrawlArticle,
} from "./firecrawl-article.js";

export async function prepareArticle(
  candidate: ArticleCandidate
): Promise<{
  article: PreparedArticle;
  filterSummary: string;
}> {
  if (candidate.via === "rss") {
    return {
      article: await prepareRssArticle(
        candidate.item, candidate.source
      ),
      filterSummary:
        candidate.item.summary,
    };
  }

  if (candidate.via === "firecrawl") {
    const prepared =
      prepareFirecrawlArticle(
        candidate.scraped,
        candidate.source
      );

    const content =
      normalizeText(
        prepared.content
      );

    validateArticleContent(
      content,
      candidate.url
    );

    const filterSummary =
      normalizeText(
        prepared.description ||
        content.slice(0, 1000)
      ).slice(0, 1000);

    const article: PreparedArticle = {
      source:
        candidate.source.id,
      sourceTier:
        candidate.source.sourceTier,
      url:
        candidate.url,
      title:
        normalizeText(
          prepared.title
        ),
      language:
        candidate.source.language,
      status:
        candidate.source.defaultStatus,
      content,
      publishedAt:
        new Date().toISOString(),
      publishedAtSource:
        "fallback",
    };

    console.log(
      JSON.stringify({
        event:
          "article_prepared",
        source:
          candidate.source.id,
        via:
          candidate.via,
        url:
          candidate.url,
        contentChars:
          content.length,
        publishedAtSource:
          "fallback",
        filterInput:
          prepared.description
            ? "description"
            : "content-prefix",
      })
    );

    return {
      article,
      filterSummary,
    };
  }

  const {
    source,
    url,
    html,
  } = candidate;

  if (
    !source.extraction
      ?.contentSelector
  ) {
    throw new Error(
      `Extrator não configurado: ${source.id}`
    );
  }

  const $ = cheerio.load(
    html
  );

  const title =
    normalizeText(
      $(
        source.extraction
          .titleSelector ?? "h1"
      )
        .first()
        .text()
    );

  if (!title) {
    throw new Error(
      `Título de artigo ausente: ${url}`
    );
  }

  const description =
    $(
      'meta[name="description"]'
    ).attr("content") ?? "";

  const date =
    $(
      'meta[property="article:published_time"]'
    ).attr("content") ??
    $("time[datetime]")
      .first()
      .attr("datetime");

  const dateMs =
    Date.parse(
      date ?? ""
    );

  const publishedAtSource:
    PublishedAtSource =
    Number.isFinite(dateMs)
      ? "page"
      : "fallback";

  $(
    "script, style, nav, footer, header, aside, iframe"
  ).remove();

  const contentRoots =
    $(
      source.extraction
        .contentSelector
    );

  if (
    contentRoots.length === 0
  ) {
    throw new Error(
      `Nenhum elemento encontrado usando o seletor "${source.extraction.contentSelector}" para ${url}`
    );
  }

  for (
    const removeSelector of
    source.extraction
      .removeSelectors ?? []
  ) {
    const selector =
      removeSelector.trim();

    if (!selector) {
      continue;
    }

    contentRoots
      .find(selector)
      .remove();
  }

  const paragraphs =
    contentRoots
      .map((_, element) =>
        $(element)
          .text()
          .trim()
      )
      .get()
      .filter(Boolean);

  let content =
    normalizeText(
      paragraphs.join("\n\n")
    );

  // Limpeza adicional de força bruta para eliminar qualquer tag iframe residual
  content = content
    .replace(/<iframe[\s\S]*?(?:<\/iframe>|\/>)/gi, "")
    .replace(/<iframe[^>]*>/gi, "")
    .trim();

  validateArticleContent(
    content,
    url
  );

  const filterSummary =
    normalizeText(
      description ||
      paragraphs[0] ||
      ""
    ).slice(0, 1000);

  const article:
    PreparedArticle = {
    source:
      source.id,
    sourceTier:
      source.sourceTier,
    url,
    title,
    language:
      source.language,
    status:
      source.defaultStatus,
    content,
    publishedAt:
      Number.isFinite(
        dateMs
      )
        ? new Date(
          dateMs
        ).toISOString()
        : new Date()
          .toISOString(),
    publishedAtSource,
  };

  console.log(
    JSON.stringify({
      event:
        "article_prepared",
      source:
        source.id,
      via:
        candidate.via,
      url,
      contentChars:
        content.length,
      publishedAtSource,
      filterInput:
        description
          ? "description"
          : "first-paragraph",
    })
  );

  return {
    article,
    filterSummary,
  };
}