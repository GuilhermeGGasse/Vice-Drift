import { setTimeout as sleep } from "node:timers/promises";

import type { CrawlConfig } from "./sources.js";

import {
  assertAllowedHost,
  crawlPageKind,
  DiscoverySkip,
  normalizeDiscoveryUrl,
} from "./url-policy.js";

import {
  CRAWLER_AGENT,
  parseRobots,
} from "./robots.js";

const REQUEST_TIMEOUT_MS = 10_000;
const MAX_HTML_BYTES = 2_000_000;
const MAX_ROBOTS_BYTES = 512_000;
const MAX_REDIRECTS = 5;

const REDIRECTS = new Set([
  301,
  302,
  303,
  307,
  308,
]);

async function readLimited(
  response: Response,
  limit: number
): Promise<string> {
  if (
    Number(
      response.headers.get("content-length")
    ) > limit
  ) {
    await response.body?.cancel();

    throw new Error(
      "Resposta HTTP excede limite de bytes."
    );
  }

  const reader =
    response.body?.getReader();

  if (!reader) {
    return "";
  }

  const chunks: Uint8Array[] = [];

  let size = 0;

  try {
    while (true) {
      const {
        done,
        value,
      } = await reader.read();

      if (done) {
        break;
      }

      size += value.length;

      if (size > limit) {
        await reader.cancel();

        throw new Error(
          "Resposta HTTP excede limite de bytes."
        );
      }

      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const buffer = Buffer.concat(chunks);

  // Verifica o charset no header content-type, se houver (ex: charset=iso-8859-1 ou utf-8)
  const contentType = response.headers.get("content-type") || "";
  const charsetMatch = contentType.match(/charset=([a-zA-Z0-9_-]+)/i);
  const declaredCharset = charsetMatch ? charsetMatch[1].toLowerCase() : "utf-8";

  // Tenta decodificar usando o charset declarado ou UTF-8 por padrão, com fallback seguro
  try {
    const decoder = new TextDecoder(declaredCharset, { fatal: false });
    return decoder.decode(buffer);
  } catch {
    const fallbackDecoder = new TextDecoder("utf-8", { fatal: false });
    return fallbackDecoder.decode(buffer);
  }
}

/**
 * Resolves a redirect target while preserving
 * transport-level URL details such as a trailing slash.
 *
 * normalizeDiscoveryUrl intentionally removes some
 * representational differences for identity/deduplication,
 * so it must not be used as the actual HTTP redirect target.
 */
function resolveHttpUrl(
  raw: string,
  base?: string
): string {
  const url = new URL(
    raw,
    base
  );

  if (
    ![
      "http:",
      "https:",
    ].includes(url.protocol) ||
    url.username ||
    url.password
  ) {
    throw new Error(
      "URL HTTP(S) sem credenciais obrigatória."
    );
  }

  url.hash = "";

  return url.href;
}

/**
 * Per-run robots promises prevent duplicate requests;
 * nothing is cached across runs.
 */
export function createCrawlHttp(
  config: CrawlConfig
) {
  const deadline =
    Date.now() +
    config.maxDurationMs;

  const robots =
    new Map<
      string,
      Promise<
        ReturnType<
          typeof parseRobots
        >
      >
    >();

  const nextRequestAt =
    new Map<
      string,
      number
    >();

  /**
   * Normalized discovery identities that have
   * already been reserved by a getPage() call.
   *
   * This prevents separate workers from downloading
   * the same logical page while still allowing one
   * request to follow redirects that normalize to
   * the same identity, such as:
   *
   * /article -> /article/
   */
  const fetched =
    new Set<string>();

  const counts = {
    pageRequests: 0,
    robotsRequests: 0,
  };

  function remaining(): number {
    const ms =
      deadline -
      Date.now();

    if (ms <= 0) {
      throw new DiscoverySkip(
        "duration",
        "Limite de duração do crawling atingido."
      );
    }

    return ms;
  }

  async function request(
    url: string
  ): Promise<Response> {
    assertAllowedHost(
      url,
      config.allowedHosts
    );

    return fetch(
      url,
      {
        redirect: "manual",

        headers: {
          "User-Agent":
            `${CRAWLER_AGENT}/1.0 (GTA VI content discovery)`,

          Accept:
            "text/html,application/xhtml+xml,text/plain;q=0.9",
        },

        signal:
          AbortSignal.timeout(
            Math.min(
              REQUEST_TIMEOUT_MS,
              remaining()
            )
          ),
      }
    );
  }

  async function loadRobots(
    origin: string
  ) {
    let requestUrl =
      `${origin}/robots.txt`;

    const redirectChain =
      new Set<string>();

    for (
      let hop = 0;
      hop <= MAX_REDIRECTS;
      hop++
    ) {
      remaining();

      if (
        redirectChain.has(
          requestUrl
        )
      ) {
        throw new Error(
          `Loop de redirect em robots.txt: ${requestUrl}`
        );
      }

      redirectChain.add(
        requestUrl
      );

      counts.robotsRequests++;

      const response =
        await request(
          requestUrl
        );

      if (
        REDIRECTS.has(
          response.status
        )
      ) {
        const location =
          response.headers.get(
            "location"
          );

        await response.body?.cancel();

        if (!location) {
          throw new Error(
            "Redirect sem destino."
          );
        }

        const redirectedUrl =
          resolveHttpUrl(
            location,
            requestUrl
          );

        const redirected =
          new URL(
            redirectedUrl
          );

        /**
         * robots.txt is scoped to an origin.
         * Do not silently move its policy lookup
         * to another origin.
         */
        if (
          redirected.origin !==
          origin
        ) {
          throw new Error(
            "Redirect de robots.txt para outra origem não permitido."
          );
        }

        requestUrl =
          redirectedUrl;

        continue;
      }

      if (
        response.status ===
        404 ||
        response.status ===
        410
      ) {
        await response.body?.cancel();

        return parseRobots(
          ""
        );
      }

      if (!response.ok) {
        await response.body?.cancel();

        throw new Error(
          `robots.txt indisponível: HTTP ${response.status}`
        );
      }

      if (
        response.headers
          .get("content-type")
          ?.includes(
            "text/html"
          )
      ) {
        await response.body?.cancel();

        throw new Error(
          "robots.txt retornou HTML."
        );
      }

      return parseRobots(
        await readLimited(
          response,
          MAX_ROBOTS_BYTES
        )
      );
    }

    throw new Error(
      "Limite de redirects de robots.txt atingido."
    );
  }

  async function policy(
    url: URL
  ) {
    if (
      !robots.has(
        url.origin
      )
    ) {
      robots.set(
        url.origin,
        loadRobots(
          url.origin
        )
      );
    }

    return robots.get(
      url.origin
    )!;
  }

  async function getPage(
    raw: string,
    knownUrls?: ReadonlySet<string>
  ): Promise<{
    url: string;
    html: string;
  }> {
    /**
     * requestUrl preserves the exact transport URL.
     *
     * identityUrl is the normalized logical identity
     * used by policy, registry-style deduplication
     * and knownUrls.
     */
    let requestUrl =
      resolveHttpUrl(
        raw
      );

    let identityUrl =
      normalizeDiscoveryUrl(
        requestUrl
      );

    /**
     * Exact HTTP URLs followed by this single request.
     * Unlike `fetched`, this intentionally preserves
     * trailing slashes so:
     *
     * /page -> /page/
     *
     * is not mistaken for a redirect loop.
     */
    const redirectChain =
      new Set<string>();

    /**
     * Logical identities reserved by this getPage()
     * call. A redirect is allowed to remain within
     * an identity already owned by this request.
     */
    const ownedIdentities =
      new Set<string>();

    for (
      let hop = 0;
      hop <= MAX_REDIRECTS;
      hop++
    ) {
      remaining();

      if (
        redirectChain.has(
          requestUrl
        )
      ) {
        throw new DiscoverySkip(
          "redirect-loop",
          `Loop de redirect detectado: ${requestUrl}`
        );
      }

      redirectChain.add(
        requestUrl
      );

      const parsed =
        assertAllowedHost(
          requestUrl,
          config.allowedHosts
        );

      const kind =
        crawlPageKind(
          identityUrl,
          config
        );

      if (!kind) {
        throw new DiscoverySkip(
          "path",
          "Caminho fora da política de crawling."
        );
      }

      if (
        kind === "article" &&
        knownUrls?.has(
          identityUrl
        )
      ) {
        throw new DiscoverySkip(
          "duplicate",
          "Destino já descoberto."
        );
      }

      const rule =
        await policy(
          parsed
        );

      /**
       * robots.txt should evaluate the actual URL
       * that will be requested, including its
       * transport pathname representation.
       */
      if (
        !rule.allows(
          requestUrl
        )
      ) {
        throw new DiscoverySkip(
          "robots",
          `Bloqueado por robots.txt: ${requestUrl}`
        );
      }

      /**
       * Another getPage() call already owns this
       * logical identity.
       *
       * Redirects inside this same request may point
       * to an equivalent normalized identity
       * (/page -> /page/), so identities owned by
       * this call remain allowed.
       */
      if (
        fetched.has(
          identityUrl
        ) &&
        !ownedIdentities.has(
          identityUrl
        )
      ) {
        throw new DiscoverySkip(
          "duplicate",
          `URL já requisitada neste crawl: ${identityUrl}`
        );
      }

      if (
        !ownedIdentities.has(
          identityUrl
        )
      ) {
        fetched.add(
          identityUrl
        );

        ownedIdentities.add(
          identityUrl
        );
      }

      if (
        counts.pageRequests >=
        config.maxPages
      ) {
        throw new DiscoverySkip(
          "pages",
          "Limite de páginas do crawling atingido."
        );
      }

      const scheduled =
        Math.max(
          Date.now(),
          nextRequestAt.get(
            parsed.origin
          ) ?? 0
        );

      const delay =
        Math.max(
          config.delayMs,
          rule.delayMs
        );

      if (
        scheduled >=
        deadline
      ) {
        throw new DiscoverySkip(
          "duration",
          "Intervalo de acesso excede duração do crawling."
        );
      }

      nextRequestAt.set(
        parsed.origin,
        scheduled +
        delay
      );

      /**
       * Reserve before awaiting:
       * concurrent workers cannot overrun
       * the page budget.
       */
      counts.pageRequests++;

      if (
        scheduled >
        Date.now()
      ) {
        await sleep(
          scheduled -
          Date.now()
        );
      }

      const response =
        await request(
          requestUrl
        );

      if (
        REDIRECTS.has(
          response.status
        )
      ) {
        const location =
          response.headers.get(
            "location"
          );

        await response.body?.cancel();

        if (!location) {
          throw new Error(
            "Redirect sem destino."
          );
        }

        /**
         * Preserve the HTTP representation of the
         * redirect target. Do NOT normalize this
         * before making the next request.
         *
         * Example:
         *
         * /grand-theft-auto-6
         *   ->
         * /grand-theft-auto-6/
         *
         * Both may share the same discovery identity,
         * but the server still requires the second
         * transport URL.
         */
        requestUrl =
          resolveHttpUrl(
            location,
            requestUrl
          );

        identityUrl =
          normalizeDiscoveryUrl(
            requestUrl
          );

        /**
         * The next iteration validates host,
         * path, robots and duplicate ownership
         * before requesting the redirect target.
         */
        continue;
      }

      if (!response.ok) {
        await response.body?.cancel();

        throw new Error(
          `Falha HTTP na descoberta: ${response.status}`
        );
      }

      if (
        !/^(?:text\/html|application\/xhtml\+xml)\b/i.test(
          response.headers.get(
            "content-type"
          ) ?? ""
        )
      ) {
        await response.body?.cancel();

        throw new Error(
          "Página de crawling não é HTML."
        );
      }

      return {
        /**
         * Return the normalized identity so the
         * rest of the ingestion pipeline preserves
         * its existing URL semantics.
         */
        url: identityUrl,

        html:
          await readLimited(
            response,
            config.maxHtmlBytes ??
            MAX_HTML_BYTES
          )
      };
    }

    throw new Error(
      "Limite de redirects do crawling atingido."
    );
  }

  return {
    getPage,
    counts,
    remaining,
  };
}