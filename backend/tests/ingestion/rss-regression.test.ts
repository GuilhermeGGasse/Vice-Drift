import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ parse: vi.fn() }));
vi.mock("rss-parser", () => ({ default: class { parseURL = mocks.parse; } }));
import { collectRssItems } from "../../services/ingestion/rss.js";

afterEach(() => vi.restoreAllMocks());

// Captured against the original RSS implementation BEFORE centralizing filters.
// Includes awkward legacy behavior: Portuguese, HTML fallback, empty snippets,
// neutral editorials, summary-only mentions and ambiguous contextual matches.
it("preserves exact RSS acceptance, scores, reasons and filter inputs", async () => {
  const cases = [
    { title: "GTA 6 gameplay trailer", contentSnippet: "New gameplay footage." },
    { title: "GTA 6 Limited-Edition DualSense Controllers", contentSnippet: "Special controllers." },
    { title: "PlayStation event", contentSnippet: "GTA 6 is one of many games." },
    { title: "GTA 6 makes an athlete laugh", contentSnippet: "An interview." },
    { title: "Rockstar Games Announces Studio Changes", contentSnippet: "Internal restructuring." },
    { title: "GTA 6 ganha novo trailer", contentSnippet: "Novas informações sobre o jogo." },
    { title: "GTA 6 tem camisetas promocionais", contentSnippet: "Novas camisetas disponíveis." },
    { title: "Vice City revisited", contentSnippet: "A retrospective of Vice City." },
    { title: "New game announced", contentSnippet: "   ", content: "GTA 6 gameplay" },
    { title: "GTA 6 merchandise", contentSnippet: "Gameplay trailer", content: "controller discount" },
    { title: "GTA 6 merchandise", content: "<p>controller discount</p>" },
    { title: "Other news", "content:encoded": "GTA 6 gameplay" },
    { title: "GTA 6 release", contentSnippet: "controller sale gameplay" },
    { title: "  GTA VI official announcement  ", contentSnippet: "Rockstar Games has confirmed the trailer." },
  ];
  mocks.parse.mockResolvedValue({ items: cases.map((item, i) => ({ ...item, link: `https://example.test/${i}` })) });
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const accepted = await collectRssItems({ dryRun: true, logDecisions: true });
  const decisions = log.mock.calls.map(([line]) => JSON.parse(line)).filter((e) => e.event === "rss_decision");
  expect({
    decisions,
    accepted: accepted.map(({ title, url, summary, status, sourceTier }) => ({ title, url, summary, status, sourceTier })),
  }).toMatchSnapshot();
});
