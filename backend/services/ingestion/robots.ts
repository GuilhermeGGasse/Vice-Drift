// Focused REP parser for ViceDriftBot. No sitemap discovery or remote includes.
// Matching rules follow RFC 9309: agent groups, longest path, Allow on a tie.
export const CRAWLER_AGENT = "ViceDriftBot";
type Rule = { allow: boolean; path: string };
type Group = { agents: string[]; rules: Rule[]; delayMs: number };

// Literal segments avoid constructing a backtracking regex from an untrusted
// robots file with an arbitrary number of wildcards.
function matches(path: string, pattern: string, anchoredEnd: boolean): boolean {
  const parts = pattern.split("*");
  if (!path.startsWith(parts[0])) return false;
  let position = parts[0].length;
  if (parts.length === 1) return !anchoredEnd || position === path.length;
  for (let index = 1; index < parts.length; index++) {
    const part = parts[index];
    if (anchoredEnd && index === parts.length - 1) {
      return path.endsWith(part) && path.length - part.length >= position;
    }
    const found = path.indexOf(part, position);
    if (found < 0) return false;
    position = found + part.length;
  }
  return true;
}

function comparablePath(value: string): string {
  return value.replace(/[^\x21-\x7e]/gu, (char) => encodeURIComponent(char))
    .replace(/%([0-9a-f]{2})/gi, (encoded, hex: string) => {
      const char = String.fromCharCode(parseInt(hex, 16));
      return /[a-z0-9._~-]/i.test(char) ? char : encoded.toUpperCase();
    });
}

export function parseRobots(text: string, agent = CRAWLER_AGENT) {
  if (/<(?:!doctype|html|body)\b/i.test(text)) throw new Error("robots.txt retornou HTML.");
  const groups: Group[] = [];
  let current: Group | undefined;
  let hasRules = false;
  for (const raw of text.replace(/^\uFEFF/, "").split(/\r?\n|\r/)) {
    const line = raw.split("#", 1)[0].trim();
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === "user-agent") {
      if (!current || hasRules) {
        current = { agents: [], rules: [], delayMs: 0 };
        groups.push(current);
        hasRules = false;
      }
      current.agents.push(value.toLowerCase());
    } else if (current && (key === "allow" || key === "disallow")) {
      hasRules = true;
      if (value.startsWith("/")) current.rules.push({ allow: key === "allow", path: comparablePath(value) });
    } else if (current && key === "crawl-delay") {
      hasRules = true;
      const seconds = Number(value);
      if (!Number.isFinite(seconds) || seconds < 0) throw new Error("Crawl-delay inválido.");
      current.delayMs = Math.max(current.delayMs, seconds * 1000);
    }
  }
  const specific = groups.filter((group) => group.agents.includes(agent.toLowerCase()));
  const applicable = specific.length ? specific : groups.filter((group) => group.agents.includes("*"));
  const rules = applicable.flatMap((group) => group.rules);
  return {
    delayMs: Math.max(0, ...applicable.map((group) => group.delayMs)),
    allows(raw: string): boolean {
      const url = new URL(raw);
      const path = comparablePath(url.pathname + url.search);
      let bestLength = -1;
      let allowed = true;
      for (const rule of rules) {
        const end = rule.path.endsWith("$");
        const pattern = end ? rule.path.slice(0, -1) : rule.path;
        if (!matches(path, pattern, end)) continue;
        const length = Buffer.byteLength(pattern.replace(/\*/g, ""));
        if (length > bestLength || (length === bestLength && rule.allow)) {
          bestLength = length;
          allowed = rule.allow;
        }
      }
      return allowed;
    },
  };
}
