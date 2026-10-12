export type CacheCompatibilityDecision =
  | "allow"
  | "review"
  | "block";

export interface CacheCompatibilityResult {
  decision: CacheCompatibilityDecision;
  reason: string;
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/grand theft auto\s*vi/g, "gta 6")
    .replace(/grand theft auto\s*v\b/g, "gta 5")
    .replace(/\bgta\s*vi\b/g, "gta 6")
    .replace(/\bgta\s*v\b/g, "gta 5")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function gameScope(
  text: string,
): "gta5" | "gta6" | "unknown" | "mixed" {
  const hasGta5 = /\bgta 5\b/.test(text);
  const hasGta6 = /\bgta 6\b/.test(text);

  if (hasGta5 && hasGta6) return "mixed";
  if (hasGta5) return "gta5";
  if (hasGta6) return "gta6";
  return "unknown";
}

function hasPastIntent(text: string): boolean {
  return /\bwhen was\b|\bwhen did\b|\bwas released\b/.test(text);
}

function hasFutureIntent(text: string): boolean {
  return /\bwhen will\b|\bwill be released\b|\bnext .* trailer\b/.test(text);
}

function hasNegatedConfirmation(text: string): boolean {
  return /\bnot confirmed\b|\bnot officially confirmed\b|\bhas not confirmed\b|\bnever confirmed\b|\bno official announcement\b/.test(text);
}

function hasOfficialFraming(text: string): boolean {
  return /\bofficial\b|\bofficially\b|\bconfirmed\b|\bannounced\b|\brevealed\b/.test(text);
}

function hasUncertainFraming(text: string): boolean {
  return /\brumou?rs?\b|\brumou?red\b|\bunverified\b|\bunconfirmed\b|\bestimates?\b|\bestimated\b|\bspeculation\b|\bspeculative\b|\bexpected\b|\bpossible\b|\bcould include\b/.test(text);
}

function hasSameSpecificAttribute(
  a: string,
  b: string,
): boolean {
  const attributes = [
    /\bmap size\b/,
    /\bregions?\b/,
    /\bhonor system\b/,
  ];

  return attributes.some((pattern) => pattern.test(a) && pattern.test(b));
}

export function checkSemanticCacheCompatibility(input: {
  currentPrompt: string;
  cachedPrompt: string;
}): CacheCompatibilityResult {
  const current = normalize(input.currentPrompt);
  const cached = normalize(input.cachedPrompt);

  if (!current || !cached) {
    return {
      decision: "review",
      reason: "empty-or-invalid-prompt",
    };
  }

  // Safe initial policy: identical normalized questions may reuse the cache.
  if (current === cached) {
    return {
      decision: "allow",
      reason: "normalized-prompts-match",
    };
  }

  const currentGame = gameScope(current);
  const cachedGame = gameScope(cached);

  if (
    currentGame !== "unknown" &&
    cachedGame !== "unknown" &&
    currentGame !== "mixed" &&
    cachedGame !== "mixed" &&
    currentGame !== cachedGame
  ) {
    return {
      decision: "block",
      reason: "game-scope-conflict",
    };
  }

  const temporalConflict =
    (hasPastIntent(current) && hasFutureIntent(cached)) ||
    (hasPastIntent(cached) && hasFutureIntent(current));

  if (temporalConflict) {
    return {
      decision: "block",
      reason: "temporal-direction-conflict",
    };
  }

  const currentNegated = hasNegatedConfirmation(current);
  const cachedNegated = hasNegatedConfirmation(cached);
  const currentOfficial = hasOfficialFraming(current) && !currentNegated;
  const cachedOfficial = hasOfficialFraming(cached) && !cachedNegated;

  if (
    (currentNegated && cachedOfficial) ||
    (cachedNegated && currentOfficial)
  ) {
    return {
      decision: "block",
      reason: "confirmation-negation-conflict",
    };
  }

  const certaintyConflict =
    hasSameSpecificAttribute(current, cached) &&
    (
      (currentOfficial && hasUncertainFraming(cached)) ||
      (cachedOfficial && hasUncertainFraming(current))
    );

  if (certaintyConflict) {
    return {
      decision: "block",
      reason: "official-vs-estimate-conflict",
    };
  }

  // Fail closed: semantic similarity alone is not enough to authorize reuse.
  return {
    decision: "review",
    reason: "compatibility-not-proven",
  };
}