import { isIP } from "node:net";
import type { CrawlConfig } from "./sources.js";

export class DiscoverySkip extends Error {
  constructor(public readonly reason: string, message = reason) { super(message); }
}

/** No query sorting/removal: preserve identifiers, pagination and legacy registry keys. */
export function normalizeDiscoveryUrl(
  raw: string,
  base?: string
): string {
  const url = new URL(raw, base);

  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password
  ) {
    throw new Error(
      "URL HTTP(S) sem credenciais obrigatória."
    );
  }

  url.hash = "";

  if (
    url.pathname.length > 1 &&
    url.pathname.endsWith("/")
  ) {
    url.pathname =
      url.pathname.slice(0, -1);
  }

  return url.href;
}

export function pathMatches(path: string, pattern: string): boolean {
  if (!pattern.startsWith("/")) throw new Error(`Padrão de caminho inválido: ${pattern}`);
  const end = pattern.endsWith("$");
  const literal = end ? pattern.slice(0, -1) : pattern;
  const expression = literal.split("*").map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp(`^${expression}${end ? "$" : ""}`).test(path);
}

export function assertAllowedHost(raw: string, hosts: string[]): URL {
  const url = new URL(normalizeDiscoveryUrl(raw));
  const hostname = url.hostname.toLowerCase();
  if (!hosts.some((host) => host.toLowerCase() === hostname) || url.port ||
    isIP(hostname.replace(/^\[|\]$/g, "")) || hostname === "localhost" ||
    !hostname.includes(".") || /\.(?:localhost|local|internal)$/.test(hostname)) {
    throw new DiscoverySkip("host", `Host não permitido para discovery: ${hostname}`);
  }
  return url;
}

export function crawlPageKind(raw: string, config: CrawlConfig): "navigation" | "article" | null {
  const url = assertAllowedHost(raw, config.allowedHosts);
  const path = url.pathname;
  // Fail closed on encoded separators or invalid escapes; exclusions also apply
  // to decoded unreserved characters (e.g. /%61ds must not bypass /ads).
  if (/%(?:2f|5c|00|25)/i.test(path)) return null;
  let decoded: string;
  try { decoded = decodeURIComponent(path); } catch { return null; }
  if (config.excludePaths.some((pattern) => pathMatches(path, pattern) || pathMatches(decoded, pattern))) return null;
  // Navigation wins on overlap. These pages are NEVER candidates for ingestion.
  if (config.navigationPaths.some((pattern) => pathMatches(path, pattern) || pathMatches(decoded, pattern))) return "navigation";
  if (config.articlePaths.some((pattern) => pathMatches(path, pattern) && pathMatches(decoded, pattern))) return "article";
  return null;
}

export function validateCrawlConfig(config: CrawlConfig): void {
  for (const [name, value] of Object.entries(config)) {
    if (typeof value === "number" && (!Number.isSafeInteger(value) || value < 0)) {
      throw new Error(`Limite inválido: ${name}`);
    }
  }
  if (!config.startUrls.length || !config.allowedHosts.length || !config.articlePaths.length ||
    !(config.maxPages > 0) || !(config.maxQueueSize > 0) ||
    !(config.concurrency > 0 && config.concurrency <= 4) ||
    !(config.maxDurationMs > 0) || !(config.cooldownMs > 0) || !(config.delayMs >= 0) ||
    !(config.maxDepth >= 0)) throw new Error("Configuração de crawling inválida.");
  for (const pattern of [...config.navigationPaths, ...config.articlePaths, ...config.excludePaths]) pathMatches("/", pattern);
  for (const url of config.startUrls) {
    if (!crawlPageKind(url, config)) throw new Error(`URL inicial fora dos caminhos permitidos: ${url}`);
  }
}

/** Preserve original keys, plus the trailing-slash variant used by older RSS rows. */
export function discoveryUrlAliases(...urls: string[]): string[] {
  const aliases = new Set<string>();
  for (const raw of urls) {
    aliases.add(raw);
    const normalized = normalizeDiscoveryUrl(raw);
    aliases.add(normalized);
    const parsed = new URL(normalized);
    if (parsed.pathname !== "/") {
      parsed.pathname += "/";
      aliases.add(parsed.href);
    }
  }
  return [...aliases];
}
