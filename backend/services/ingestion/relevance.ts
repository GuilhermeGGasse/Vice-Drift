const strongTerms = [
  "gta 6",
  "gta vi",
  "grand theft auto 6",
  "grand theft auto vi",
];

const mediumTerms = [
  "grand theft auto",
  "rockstar games",
  "rockstar north",
  "leonida",
  "vice city",
  "jason duval",
  "lucia",
];

const weakTerms = [
  "rockstar",
  "gta",
];

export interface RelevanceResult {
  relevant: boolean;
  score: number;
  reason:
    | "strong-title-match"
    | "strong-title-plus-context"
    | "summary-only-match"
    | "contextual-match"
    | "weak-match"
    | "no-match";
  matchedTerms: string[];
}

function findMatches(
  text: string,
  terms: string[]
): string[] {
  return terms.filter((term) =>
    text.includes(term)
  );
}

function removeCoveredMatches(
  matches: string[],
  strongerMatches: string[]
): string[] {
  return matches.filter((match) =>
    !strongerMatches.some(
      (stronger) =>
        stronger.includes(match)
    )
  );
}

export function checkGta6Relevance(
  title: string,
  summary: string
): RelevanceResult {
  const normalizedTitle =
    title.toLowerCase();

  const normalizedSummary =
    summary.toLowerCase();

  const strongTitle =
    findMatches(
      normalizedTitle,
      strongTerms
    );

  const strongSummary =
    findMatches(
      normalizedSummary,
      strongTerms
    );

   const rawMediumTitle =
  findMatches(
    normalizedTitle,
    mediumTerms
  );

const rawMediumSummary =
  findMatches(
    normalizedSummary,
    mediumTerms
  );

const mediumTitle =
  removeCoveredMatches(
    rawMediumTitle,
    strongTitle
  );

const mediumSummary =
  removeCoveredMatches(
    rawMediumSummary,
    strongSummary
  );

const rawWeakTitle =
  findMatches(
    normalizedTitle,
    weakTerms
  );

const rawWeakSummary =
  findMatches(
    normalizedSummary,
    weakTerms
  );

const weakTitle =
  removeCoveredMatches(
    rawWeakTitle,
    [
      ...strongTitle,
      ...mediumTitle,
    ]
  );

const weakSummary =
  removeCoveredMatches(
    rawWeakSummary,
    [
      ...strongSummary,
      ...mediumSummary,
    ]
  );

  let score = 0;

  score += strongTitle.length * 10;
  score += strongSummary.length * 4;

  score += mediumTitle.length * 3;
  score += mediumSummary.length * 1;

  score += weakTitle.length * 1;

  const matchedTerms = [
    ...new Set([
      ...strongTitle,
      ...strongSummary,
      ...mediumTitle,
      ...mediumSummary,
      ...weakTitle,
      ...weakSummary,
    ]),
  ];

  if (strongTitle.length > 0) {
    return {
      relevant: true,
      score,
      reason:
        mediumTitle.length > 0 ||
        mediumSummary.length > 0
          ? "strong-title-plus-context"
          : "strong-title-match",
      matchedTerms,
    };
  }

  if (
    strongSummary.length > 0
  ) {
    return {
      relevant: false,
      score,
      reason: "summary-only-match",
      matchedTerms,
    };
  }

  if (
    mediumTitle.length >= 2 ||
    (
      mediumTitle.length >= 1 &&
      mediumSummary.length >= 1
    )
  ) {
    return {
      relevant: true,
      score,
      reason: "contextual-match",
      matchedTerms,
    };
  }

  if (
    mediumTitle.length > 0 ||
    mediumSummary.length > 0 ||
    weakTitle.length > 0 ||
    weakSummary.length > 0
  ) {
    return {
      relevant: false,
      score,
      reason: "weak-match",
      matchedTerms,
    };
  }

  return {
    relevant: false,
    score: 0,
    reason: "no-match",
    matchedTerms: [],
  };
}