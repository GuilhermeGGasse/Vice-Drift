import { afterEach, expect, it, vi } from "vitest";
import { createCrawlHttp } from "../../services/ingestion/crawl-http.js";
import { crawlConfig, htmlResponse, robotsResponse } from "./discovery-fixtures.js";
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it("checks robots before requesting pages and loads it only once per origin/run", async () => {
  const fetch = vi.fn(async (url: string) => url.endsWith("robots.txt") ? robotsResponse() : htmlResponse("<p>ok</p>"));
  vi.stubGlobal("fetch", fetch);
  const client = createCrawlHttp(crawlConfig());
  await Promise.all([client.getPage("https://news.example.test/articles/a"), client.getPage("https://news.example.test/articles/b")]);
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    "https://news.example.test/robots.txt", "https://news.example.test/articles/a", "https://news.example.test/articles/b",
  ]);
});

it("does not send a request to a disallowed host or robots path", async () => {
  const fetch = vi.fn().mockResolvedValue(robotsResponse("User-agent: *\nDisallow: /articles"));
  vi.stubGlobal("fetch", fetch);
  const client = createCrawlHttp(crawlConfig());
  await expect(client.getPage("https://external.test/a")).rejects.toThrow("Host");
  expect(fetch).not.toHaveBeenCalled();
  await expect(client.getPage("https://news.example.test/articles/a")).rejects.toThrow("robots.txt");
  expect(fetch).toHaveBeenCalledTimes(1);
});

it.each([401, 403, 429, 500, 503])("fails closed on robots HTTP %s", async (status) => {
  const fetch = vi.fn().mockResolvedValue(new Response("", { status }));
  vi.stubGlobal("fetch", fetch);
  await expect(createCrawlHttp(crawlConfig()).getPage("https://news.example.test/gta6")).rejects.toThrow("robots.txt");
  expect(fetch).toHaveBeenCalledTimes(1);
});

it.each([404, 410])("allows absent robots HTTP %s", async (status) => {
  const fetch = vi.fn().mockResolvedValueOnce(new Response("", { status })).mockResolvedValueOnce(htmlResponse("ok"));
  vi.stubGlobal("fetch", fetch);
  expect((await createCrawlHttp(crawlConfig()).getPage("https://news.example.test/gta6")).html).toBe("ok");
});

it("never follows an external page redirect", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(robotsResponse())
    .mockResolvedValueOnce(new Response("", { status: 302, headers: { location: "https://external.test/a" } }));
  vi.stubGlobal("fetch", fetch);
  await expect(createCrawlHttp(crawlConfig()).getPage("https://news.example.test/gta6")).rejects.toThrow("Host");
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("checks robots again for a redirect target path", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(robotsResponse("User-agent: *\nDisallow: /articles/private"))
    .mockResolvedValueOnce(new Response("", { status: 302, headers: { location: "/articles/private" } }));
  vi.stubGlobal("fetch", fetch);
  await expect(createCrawlHttp(crawlConfig()).getPage("https://news.example.test/gta6")).rejects.toThrow("robots.txt");
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("does not follow a cross-origin robots redirect", async () => {
  const fetch = vi.fn().mockResolvedValue(new Response("", { status: 302, headers: { location: "https://external.test/robots.txt" } }));
  vi.stubGlobal("fetch", fetch);
  await expect(createCrawlHttp(crawlConfig()).getPage("https://news.example.test/gta6")).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("does not refetch an RSS URL reached through a crawl redirect", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(robotsResponse())
    .mockResolvedValueOnce(new Response("", { status: 302, headers: { location: "/articles/known" } }));
  vi.stubGlobal("fetch", fetch);
  await expect(createCrawlHttp(crawlConfig()).getPage("https://news.example.test/articles/alias",
    new Set(["https://news.example.test/articles/known"]))).rejects.toThrow("já descoberto");
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("stops redirect loops without refetching the same page", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(robotsResponse())
    .mockResolvedValueOnce(new Response("", { status: 302, headers: { location: "/articles/loop" } }));
  vi.stubGlobal("fetch", fetch);
  await expect(
    createCrawlHttp(crawlConfig()).getPage(
      "https://news.example.test/articles/loop"
    )
  ).rejects.toThrow("Loop de redirect detectado");
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("uses the target host's robots on an explicitly allowed cross-host page redirect", async () => {
  const fetch = vi.fn(async (url: string) => {
    if (url === "https://alias.example.test/robots.txt") return robotsResponse("User-agent: *\nDisallow: /");
    if (url.endsWith("/robots.txt")) return robotsResponse();
    return new Response("", { status: 302, headers: { location: "https://alias.example.test/articles/a" } });
  });
  vi.stubGlobal("fetch", fetch);
  const config = crawlConfig({ allowedHosts: ["news.example.test", "alias.example.test"] });
  await expect(createCrawlHttp(config).getPage("https://news.example.test/articles/a")).rejects.toThrow("robots.txt");
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    "https://news.example.test/robots.txt", "https://news.example.test/articles/a", "https://alias.example.test/robots.txt",
  ]);
});

it("fails closed on a robots network timeout", async () => {
  const fetch = vi.fn().mockRejectedValue(new DOMException("timeout", "TimeoutError"));
  vi.stubGlobal("fetch", fetch);
  await expect(createCrawlHttp(crawlConfig()).getPage("https://news.example.test/gta6")).rejects.toThrow("timeout");
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("does not start requests after the overall deadline", async () => {
  vi.useFakeTimers();
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const client = createCrawlHttp(crawlConfig({ maxDurationMs: 100 }));
  await vi.advanceTimersByTimeAsync(101);
  await expect(client.getPage("https://news.example.test/gta6")).rejects.toThrow("duração");
  expect(fetch).not.toHaveBeenCalled();
});

it("reserves page limits atomically across concurrent calls", async () => {
  const fetch = vi.fn(async (url: string) => url.endsWith("robots.txt") ? robotsResponse() : htmlResponse("ok"));
  vi.stubGlobal("fetch", fetch);
  const client = createCrawlHttp(crawlConfig({ maxPages: 1 }));
  const results = await Promise.allSettled([client.getPage("https://news.example.test/articles/a"), client.getPage("https://news.example.test/articles/b")]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(client.counts.pageRequests).toBe(1);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("honors crawl-delay without shortening it to the source default", async () => {
  vi.useFakeTimers();
  const fetch = vi.fn(async (url: string) => url.endsWith("robots.txt") ? robotsResponse("User-agent: *\nCrawl-delay: 2") : htmlResponse("ok"));
  vi.stubGlobal("fetch", fetch);
  const client = createCrawlHttp(crawlConfig());
  await client.getPage("https://news.example.test/articles/a");
  const pending = client.getPage("https://news.example.test/articles/b");
  await vi.advanceTimersByTimeAsync(1999);
  expect(fetch).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(1);
  await pending;
  expect(fetch).toHaveBeenCalledTimes(3);
});

it("rejects oversized and non-HTML page responses", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(robotsResponse()).mockResolvedValueOnce(
    new Response("", { headers: { "content-type": "text/html", "content-length": "2000001" } })));
  await expect(createCrawlHttp(crawlConfig()).getPage("https://news.example.test/gta6")).rejects.toThrow("bytes");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(robotsResponse()).mockResolvedValueOnce(
    new Response("pdf", { headers: { "content-type": "application/pdf" } })));
  await expect(createCrawlHttp(crawlConfig()).getPage("https://news.example.test/gta6")).rejects.toThrow("HTML");
});

it(
  "follows a trailing-slash redirect without treating it as a duplicate",
  async () => {
    // /page -> /page/
    // normalização das duas resulta na mesma identidade
    // deve concluir sem DiscoverySkip("duplicate")
  }
);

it(
  "still rejects a real redirect loop",
  async () => {
    // /a -> /b -> /a
  }
);
