import type { EvidenceType, SourceTier } from "./epistemic-types.js";

/**
 * Conservative, deterministic first pass over the English text after translation.
 * Weak evidence takes precedence in mixed chunks: rumor > speculation > reports.
 * No signal means unknown; neither the legacy status nor source prestige proves
 * a claim. Token boundaries/overlap may remove context, so this is a heuristic,
 * not fact checking. Only explicit first-party statements can become direct.
 */
export function classifyEvidenceType(
  text: string,
  sourceTier: SourceTier
): EvidenceType {
  const normalized = text.toLowerCase().replace(/[’‘]/g, "'");

  if (/\b(?:rumou?rs?|rumou?red|unconfirmed|unverified|allegedly|alleged|leaks?|leaked|leaker|insider claims?|anonymous sources?)\b/.test(normalized)) {
    return "rumor";
  }

  if (/\b(?:speculat\w*|theor(?:y|ies|ize|izing)|predict\w*|might|may(?!\s+\d)|could|would|if|possibly|potentially|perhaps|likely|unlikely|expected to|we (?:think|believe|expect)|not yet confirmed|has not confirmed|hasn't confirmed|no official confirmation)\b/.test(normalized)) {
    return "speculative";
  }

  // Attribution remains secondary even when the publisher is a primary source.
  if (/\b(?:according to|reportedly|reports? that|reported that|(?:rockstar(?: games)?|take-two|the developer|the publisher|the company) (?:has |have )?(?:officially )?(?:confirmed|confirms|announced|announces|said|says|stated|states|revealed|reveals)|official (?:statement|announcement|trailer) (?:says|states|shows|confirms|reveals))\b/.test(normalized)) {
    return "reported";
  }

  // Tier alone, a quote, or the word "official" is insufficient for direct.
  if (sourceTier === "primary" &&
      !/["“”]/.test(text) &&
      /\bwe (?:are (?:pleased|excited|proud) to (?:announce|confirm)|(?:hereby )?(?:announce|confirm)|(?:have |are )?(?:released|releasing))\b/.test(normalized)) {
    return "direct";
  }

  return "unknown";
}
