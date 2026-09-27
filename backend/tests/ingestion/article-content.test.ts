import { afterEach, expect, it, vi } from "vitest";
import { extractArticleContent } from "../../services/ingestion/article-content.js";
afterEach(() => vi.unstubAllGlobals());

it("extracts only supported article paragraphs and removes navigation", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
    '<div class="entry-content"><nav><p>Navigation</p></nav><p>Rockstar announced a trailer.</p><script>noise</script><p>Second paragraph.</p></div><p>Outside</p>'
  )));
  expect(await extractArticleContent("https://www.gamespot.com/articles/a")).toBe("Rockstar announced a trailer.\n\nSecond paragraph.");
});

it("reports an unavailable article", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 403 })));
  await expect(extractArticleContent("https://www.gamespot.com/a")).rejects.toThrow("403");
});

it("reports fetch timeouts", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("timed out", "TimeoutError")));
  await expect(extractArticleContent("https://www.gamespot.com/a")).rejects.toThrow("Timeout ao buscar artigo");
});

it("rejects unsupported domain substrings", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response('<div class="entry-content"><p>Text</p></div>')));
  await expect(extractArticleContent("https://gamespot.com.example.test/a")).rejects.toThrow("Nenhum extrator");
});

it("fails on selector drift instead of collecting the entire page", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<main><p>Other layout</p></main>")));
  await expect(
    extractArticleContent(
      "https://www.gamespot.com/a"
    )
  ).rejects.toThrow(
    'Nenhum elemento encontrado usando o seletor ".entry-content p"'
  );
});
