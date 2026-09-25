import {
  checkGta6Relevance,
  type RelevanceResult,
} from "./relevance.js";

export type WebDiscoveryDecision =
  | "accept"
  | "reject"
  | "review";

export interface WebDiscoveryInput {
  title: string;
  description: string;
  url: string;
}

export interface WebDiscoveryResult {
  decision: WebDiscoveryDecision;
  reason: string;
  relevance: RelevanceResult;
}

const explicitNonGta6Terms = [
  "grand theft auto v",
  "gtav",
  "gta online",
  "red dead redemption",
  "red dead online",
  "max payne",
];

const explicitGta6Terms = [
  "grand theft auto vi",
  "grand theft auto 6",
  "gta vi",
  "gta 6",
];

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function containsAny(
  text: string,
  terms: string[]
): boolean {
  return terms.some((term) =>
    text.includes(term)
  );
}

export function filterWebDiscovery(
  input: WebDiscoveryInput
): WebDiscoveryResult {
  const title = normalize(input.title);
  const description =
    normalize(input.description);

  const combined =
    `${title} ${description}`;

  const relevance =
    checkGta6Relevance(
      input.title,
      input.description
    );

  const explicitGta6 =
    containsAny(
      combined,
      explicitGta6Terms
    );

  const explicitOtherGame =
    containsAny(
      title,
      explicitNonGta6Terms
    );

  // Strong explicit GTA 6 evidence.
  if (
    relevance.reason ===
      "strong-title-match" ||
    relevance.reason ===
      "strong-title-plus-context"
  ) {
    return {
      decision: "accept",
      reason: relevance.reason,
      relevance,
    };
  }

  // GTA 6 appears explicitly in metadata even if
  // the generic RSS policy would not accept it.
  if (explicitGta6) {
    return {
      decision: "accept",
      reason: "explicit-gta6-metadata",
      relevance,
    };
  }

  // Clearly another Rockstar game/product.
  if (explicitOtherGame) {
    return {
      decision: "reject",
      reason: "explicit-non-gta6-title",
      relevance,
    };
  }

  // Clearly weak/noisy results.
  if (
    relevance.reason === "weak-match" &&
    relevance.score <= 2
  ) {
    return {
      decision: "reject",
      reason: "weak-discovery-match",
      relevance,
    };
  }

  // Everything else deserves a cheap second look.
  return {
    decision: "review",
    reason: `ambiguous:${relevance.reason}`,
    relevance,
  };
}