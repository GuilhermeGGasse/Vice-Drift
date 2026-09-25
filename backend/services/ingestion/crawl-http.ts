import { setTimeout as sleep } from "node:timers/promises";
import type { CrawlConfig } from "./sources.js";
import { assertAllowedHost, crawlPageKind, DiscoverySkip, normalizeDiscoveryUrl } from "./url-policy.js";
import { CRAWLER_AGENT, parseRobots } from "./robots.js";

const REQUEST_TIMEOUT_MS = 10_000;
const MAX_HTML_BYTES = 2_000_000;
const MAX_ROBOTS_BYTES = 512_000;
const MAX_REDIRECTS = 5;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

async function readLimited(response: Response, limit: number): Promise<string> {
  if (Number(response.headers.get("content-length")) > limit) {
    await response.body?.cancel();
    throw new Error("Resposta HTTP excede limite de bytes.");
  }
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) { await reader.cancel(); throw new Error("Resposta HTTP excede limite de bytes."); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks).toString("utf8");
}

/** Per-run robots promises prevent duplicate requests; nothing is cached across runs. */
export function createCrawlHttp(config: CrawlConfig) {
  const deadline = Date.now() + config.maxDurationMs;
  const robots = new Map<string, Promise<ReturnType<typeof parseRobots>>>();
  const nextRequestAt = new Map<string, number>();
  const fetched = new Set<string>();
  const counts = { pageRequests: 0, robotsRequests: 0 };

  function remaining(): number {
    const ms = deadline - Date.now();
    if (ms <= 0) throw new DiscoverySkip("duration", "Limite de duração do crawling atingido.");
    return ms;
  }

  async function request(url: string): Promise<Response> {
    assertAllowedHost(url, config.allowedHosts);
    return fetch(url, { redirect: "manual", headers: {
      "User-Agent": `${CRAWLER_AGENT}/1.0 (GTA VI content discovery)`,
      Accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
    }, signal: AbortSignal.timeout(Math.min(REQUEST_TIMEOUT_MS, remaining())) });
  }

  async function loadRobots(origin: string) {
    let url = `${origin}/robots.txt`;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      remaining();
      counts.robotsRequests++;
      const response = await request(url);
      if (REDIRECTS.has(response.status)) {
        const location = response.headers.get("location");
        await response.body?.cancel();
        if (!location) throw new Error("Redirect de robots.txt sem destino.");
        url = normalizeDiscoveryUrl(location, url);
        assertAllowedHost(url, config.allowedHosts);
        // Fail closed on cross-origin robots redirects, including other allowed hosts.
        if (new URL(url).origin !== origin) throw new Error("Redirect de robots.txt fora da origem.");
        continue;
      }
      if (response.status === 404 || response.status === 410) {
        await response.body?.cancel();
        return parseRobots("");
      }
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(`robots.txt indisponível: HTTP ${response.status}`);
      }
      if (response.headers.get("content-type")?.includes("text/html")) {
        await response.body?.cancel();
        throw new Error("robots.txt retornou HTML.");
      }
      return parseRobots(await readLimited(response, MAX_ROBOTS_BYTES));
    }
    throw new Error("Limite de redirects de robots.txt atingido.");
  }

  async function policy(url: URL) {
    if (!robots.has(url.origin)) robots.set(url.origin, loadRobots(url.origin));
    return robots.get(url.origin)!;
  }

  async function getPage(raw: string, knownUrls?: ReadonlySet<string>): Promise<{ url: string; html: string }> {
    let url = normalizeDiscoveryUrl(raw);
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      remaining();
      const parsed = assertAllowedHost(url, config.allowedHosts);
      const kind = crawlPageKind(url, config);
      if (!kind) throw new DiscoverySkip("path", "Caminho fora da política de crawling.");
      if (kind === "article" && knownUrls?.has(url)) throw new DiscoverySkip("duplicate", "Destino já descoberto.");
      const rule = await policy(parsed);
      if (!rule.allows(url)) throw new DiscoverySkip("robots", `Bloqueado por robots.txt: ${url}`);
      if (fetched.has(url)) throw new DiscoverySkip("duplicate", `URL já requisitada neste crawl: ${url}`);
      if (counts.pageRequests >= config.maxPages) throw new DiscoverySkip("pages", "Limite de páginas do crawling atingido.");
      const scheduled = Math.max(Date.now(), nextRequestAt.get(parsed.origin) ?? 0);
      const delay = Math.max(config.delayMs, rule.delayMs);
      if (scheduled >= deadline) throw new DiscoverySkip("duration", "Intervalo de acesso excede duração do crawling.");
      nextRequestAt.set(parsed.origin, scheduled + delay);
      // Reserve before awaiting: concurrent workers cannot overrun the budget.
      counts.pageRequests++;
      fetched.add(url);
      if (scheduled > Date.now()) await sleep(scheduled - Date.now());
      const response = await request(url);
      if (REDIRECTS.has(response.status)) {
        const location = response.headers.get("location");
        await response.body?.cancel();
        if (!location) throw new Error("Redirect sem destino.");
        url = normalizeDiscoveryUrl(location, url);
        // The next iteration validates host, path and robots BEFORE requesting.
        continue;
      }
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(`Falha HTTP na descoberta: ${response.status}`);
      }
      if (!/^(?:text\/html|application\/xhtml\+xml)\b/i.test(response.headers.get("content-type") ?? "")) {
        await response.body?.cancel();
        throw new Error("Página de crawling não é HTML.");
      }
      return { url, html: await readLimited(response, MAX_HTML_BYTES) };
    }
    throw new Error("Limite de redirects do crawling atingido.");
  }
  return { getPage, counts, remaining };
}
