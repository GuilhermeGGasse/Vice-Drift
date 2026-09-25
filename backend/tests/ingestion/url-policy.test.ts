import { expect, it } from "vitest";
import { assertAllowedHost, crawlPageKind, normalizeDiscoveryUrl, validateCrawlConfig } from "../../services/ingestion/url-policy.js";
import { crawlConfig } from "./discovery-fixtures.js";

it("normalizes only URL syntax and fragments, preserving query order and values", () => {
  expect(normalizeDiscoveryUrl("https://NEWS.example.test:443/a?b=2&a=1&utm_source=x#section"))
    .toBe("https://news.example.test/a?b=2&a=1&utm_source=x");
  expect(normalizeDiscoveryUrl("../articles/a", "https://news.example.test/gta6/")).toBe("https://news.example.test/articles/a");
  expect(normalizeDiscoveryUrl("https://news.example.test/A/")).not.toBe(normalizeDiscoveryUrl("https://news.example.test/a"));
});

it.each(["https://other.test/a", "https://news.example.test.attacker.test/a", "https://www.news.example.test/a",
  "https://user:password@news.example.test/a", "file:///a", "https://news.example.test:1234/a"])("rejects URL %s", (url) => {
  expect(() => assertAllowedHost(url, ["news.example.test"])).toThrow();
});

it.each(["127.0.0.1", "[::1]", "localhost", "service.internal"])("rejects private literal/local host %s even if configured", (host) => {
  expect(() => assertAllowedHost(`http://${host}/`, [host])).toThrow();
});

it("keeps navigation separate even if it also matches an article pattern", () => {
  expect(crawlPageKind("https://news.example.test/gta6", crawlConfig({ articlePaths: ["/*"] }))).toBe("navigation");
  expect(crawlPageKind("https://news.example.test/articles/a", crawlConfig())).toBe("article");
  expect(crawlPageKind("https://news.example.test/articles/ads/a", crawlConfig())).toBeNull();
  expect(crawlPageKind("https://news.example.test/login", crawlConfig())).toBeNull();
  expect(crawlPageKind("https://news.example.test/%67ta6", crawlConfig({ articlePaths: ["/*"] }))).toBe("navigation");
  expect(crawlPageKind("https://news.example.test/articles/%61ds/a", crawlConfig())).toBeNull();
  expect(crawlPageKind("https://news.example.test/articles/a%2fb", crawlConfig())).toBeNull();
});

it.each([{ concurrency: 0 }, { concurrency: 5 }, { maxDepth: -1 }, { maxPages: Infinity },
  { maxQueueSize: 0 }, { cooldownMs: 0 }, { articlePaths: [] }, { startUrls: ["https://external.test/"] }])("rejects unbounded/invalid crawl config %j", (overrides) => {
  expect(() => validateCrawlConfig(crawlConfig(overrides))).toThrow();
});
