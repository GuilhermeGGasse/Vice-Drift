const lowValueTerms = [
  "dualsense",
  "controller",
  "controllers",
  "merch",
  "merchandise",
  "t-shirt",
  "shirt",
  "hoodie",
  "preorder bonus",
  "pre-order bonus",
  "giveaway",
  "discount",
  "sale",
  "bundle",
  "limited-edition",
  "limited edition",
];

const highValueTerms = [
  "gameplay",
  "mechanic",
  "mechanics",
  "system",
  "systems",
  "npc",
  "npcs",
  "police",
  "wanted",
  "weapon",
  "weapons",
  "car",
  "cars",
  "vehicle",
  "vehicles",
  "mission",
  "missions",
  "character",
  "characters",
  "jason",
  "lucia",
  "leonida",
  "vice city",
  "map",
  "world",
  "story",
  "release",
  "launch",
  "fishing",
  "hunting",
  "trailer",
  "footage",
  "online",
  "multiplayer",
  "economy",
  "progression",
  "activities",
  "feature",
  "features",
  "official",
  "confirmed",
  "confirmation",
];

export interface EditorialValueResult {
  valuable: boolean;
  score: number;
  reason:
  | "high-value"
  | "low-value"
  | "neutral";
  matchedTerms: string[];
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function findMatches(
  text: string,
  terms: string[]
): string[] {
  return terms.filter((term) => {
    const pattern = new RegExp(
      `(^|[^a-z0-9])${escapeRegExp(term)}([^a-z0-9]|$)`,
      "i"
    );

    return pattern.test(text);
  });
}

function removeCoveredMatches(
  matches: string[]
): string[] {
  return matches.filter(
    (match) =>
      !matches.some(
        (other) =>
          other !== match &&
          other.includes(match)
      )
  );
}

export function checkEditorialValue(
  title: string,
  summary: string
): EditorialValueResult {
  const text =
    `${title} ${summary}`.toLowerCase();

  const highMatches =
    removeCoveredMatches(
      findMatches(text, highValueTerms)
    );

  const lowMatches =
    removeCoveredMatches(
      findMatches(text, lowValueTerms)
    );

  const score =
    highMatches.length * 2 -
    lowMatches.length * 3;

  const matchedTerms = [
    ...new Set([
      ...highMatches,
      ...lowMatches,
    ]),
  ];

  if (score > 0) {
    return {
      valuable: true,
      score,
      reason: "high-value",
      matchedTerms,
    };
  }

  if (score < 0) {
    return {
      valuable: false,
      score,
      reason: "low-value",
      matchedTerms,
    };
  }

  return {
    valuable: true,
    score: 0,
    reason: "neutral",
    matchedTerms,
  };
}