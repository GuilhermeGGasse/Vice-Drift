import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  parseURL: vi.fn(),
  query: vi.fn(),
  embedding: vi.fn(),
  translate: vi.fn(),
  extract: vi.fn(),
  release: vi.fn(),
}));

vi.mock("rss-parser", () => ({ default: class { parseURL = mocks.parseURL; } }));
vi.mock("pg", () => ({ Pool: class {
  query = mocks.query;
  async connect() { return { query: mocks.query, release: mocks.release }; }
} }));
vi.mock("../../src/config/env.js", () => ({ env: { DATABASE_URL: "unused" } }));
vi.mock("../../services/ingestion/embedding.js", () => ({ generateEmbedding: mocks.embedding }));
vi.mock("../../services/ingestion/translation.js", () => ({ translateToEnglish: mocks.translate }));
vi.mock("../../services/ingestion/article-content.js", () => ({ extractArticleContent: mocks.extract }));

import { collectRssItems } from "../../services/ingestion/rss.js";
import { prepareRssArticle } from "../../services/ingestion/rss-article.js";
import { ingestArticle, type IngestibleArticle } from "../../services/ingestion/ingest-article.js";
import { chunkText } from "../../services/ingestion/chunking.js";
import { rssSources } from "../../services/ingestion/sources.js";

const paragraphs = [
  "Rockstar Games confirmed the release date. " + "The city has many streets and buildings. ".repeat(9),
  "The game could include fishing. " + "The city has many streets and buildings. ".repeat(9),
  "An unconfirmed rumor describes new missions. " + "The city has many streets and buildings. ".repeat(9),
];
const base: IngestibleArticle = {
  source: "gamespot", sourceTier: "high", url: "https://example.test/gta6",
  title: "GTA 6 gameplay details", language: "en-US", publishedAt: "2026-01-01",
  content: paragraphs.join("\n\n"), status: "verified",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.query.mockResolvedValue({ rowCount: 0, rows: [] });
  mocks.embedding.mockResolvedValue([0.1, 0.2]);
  mocks.translate.mockImplementation(async (text: string) => text);
});

function inserts() {
  return mocks.query.mock.calls.filter(([sql]) => sql.includes("INSERT INTO embeddings"));
}

it("propagates RSS tier through preparation and persists distinct chunk evidence as JSON", async () => {
  mocks.parseURL.mockResolvedValue({ items: [{
    title: base.title, link: base.url, isoDate: base.publishedAt,
    contentSnippet: "New GTA 6 gameplay details.",
    content: paragraphs.map((p) => `<p>${p}</p>`).join(""),
  }] });
  const [item] = await collectRssItems();
  expect(item.sourceTier).toBe("high");
  const article = await prepareRssArticle(item);
  expect(article.sourceTier).toBe("high");
  await ingestArticle(article);
  const chunks = chunkText(article.content, 120, 20);
  expect(inserts()).toHaveLength(chunks.length);
  const metadata = inserts().map(([, values]) => JSON.parse(values[3]));
  expect(metadata.map((m) => m.evidenceType)).toEqual(["reported", "speculative", "rumor"]);
  metadata.forEach((m, index) => {
    expect(m).toMatchObject({ sourceTier: "high", status: "verified", chunkIndex: index, url: base.url });
    expect(mocks.embedding.mock.calls[index][0]).toBe(chunks[index].text);
    expect(inserts()[index][1][1]).toBe(chunks[index].text);
    expect(inserts()[index][1][2]).toBe("[0.1,0.2]");
  });
  expect(mocks.extract).not.toHaveBeenCalled();
});

it.each(["verified", "rumor", "rejected"] as const)("preserves legacy status %s without deriving evidence from it", async (status) => {
  await ingestArticle({ ...base, content: "No attribution or evidence cues here.", status });
  expect(JSON.parse(inserts()[0][1][3])).toMatchObject({ status, evidenceType: "unknown", sourceTier: "high" });
});

it("classifies translated chunks", async () => {
  mocks.translate.mockResolvedValue("According to Rockstar, the release date is confirmed.");
  await ingestArticle({ ...base, language: "pt-BR", content: "Segundo a Rockstar, a data está confirmada." });
  expect(JSON.parse(inserts()[0][1][3]).evidenceType).toBe("reported");
});

it("rejects invalid runtime tiers before translation, embedding or persistence", async () => {
  await expect(ingestArticle({ ...base, sourceTier: "invalid" as IngestibleArticle["sourceTier"] })).rejects.toThrow("inválidos");
  expect(mocks.translate).not.toHaveBeenCalled();
  expect(mocks.embedding).not.toHaveBeenCalled();
  expect(inserts()).toHaveLength(0);
});

it("does not start persistence when a later embedding fails", async () => {
  mocks.embedding.mockResolvedValueOnce([0.1]).mockRejectedValueOnce(new Error("provider unavailable"));
  await expect(ingestArticle(base)).rejects.toThrow("provider unavailable");
  expect(inserts()).toHaveLength(0);
  expect(mocks.query).not.toHaveBeenCalled();
});

it("does not report success when translation produces no chunks", async () => {
  mocks.translate.mockResolvedValue("   ");
  await expect(ingestArticle(base)).rejects.toThrow("Nenhum chunk");
  expect(inserts()).toHaveLength(0);
});

it("falls back to article HTML only for insufficient feed content", async () => {
  mocks.extract.mockResolvedValue(base.content);
  const article = await prepareRssArticle({ ...base, status: "verified", summary: "", feedContent: "<p>Short summary</p>" });
  expect(article.content).toBe(base.content);
  expect(article.sourceTier).toBe("high");
  expect(mocks.extract).toHaveBeenCalledWith(base.url, expect.objectContaining({ contentSelector: ".entry-content p" }));
});

it("does not lower the minimum length when the fallback is also short", async () => {
  mocks.extract.mockResolvedValue("Too short.");
  await expect(prepareRssArticle({ ...base, status: "verified", summary: "", feedContent: "<p>Short</p>" })).rejects.toThrow("muito curto");
});

it("preserves tier in the fetched HTML path", async () => {
  mocks.extract.mockResolvedValue(base.content);
  const article = await prepareRssArticle({ ...base, source: "other", sourceTier: "medium", status: "verified", summary: "", feedContent: "" });
  expect(article.sourceTier).toBe("medium");
  expect(mocks.extract).toHaveBeenCalledWith(base.url, undefined);
});

it("keeps RSS source failure isolated", async () => {
  rssSources.unshift({ id: "broken", name: "broken", feedUrl: "https://example.test/broken", language: "en-US", defaultStatus: "rumor", sourceTier: "low" });
  mocks.parseURL.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ items: [] });
  try {
    expect(await collectRssItems()).toEqual([]);
    expect(mocks.parseURL).toHaveBeenCalledTimes(2);
  } finally {
    rssSources.shift();
  }
});
