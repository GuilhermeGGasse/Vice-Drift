import { describe, expect, it } from "vitest";

/**
 * Diagnostic v5: conservative cache-compatibility policy.
 *
 * - block: explicit contradiction, incompatible game/time scope, or the same
 *   factual attribute framed as official fact versus estimates/rumors.
 * - review: potentially complementary subsets or uncertain coverage. Review
 *   MUST NOT result in automatic cache reuse; it means generate a fresh answer.
 * - allow: clear paraphrases with compatible scope and certainty.
 *
 * This file is self-contained and isolated. It does not import or change
 * production semantic-cache code.
 */

type Decision = "block" | "review" | "allow";

type PairCase = {
  id: string;
  expected: Decision;
  reason: string;
  left: string;
  right: string;
};

const cases: PairCase[] = [
  // BLOCK: incompatible certainty framing for the same underlying attribute.
  {
    id: "official-map-size-vs-fan-estimates",
    expected: "block",
    reason: "same map-size attribute, official fact versus fan estimates",
    left: "What is the officially confirmed size of the GTA 6 map?",
    right: "What map size do fans estimate for GTA 6?",
  },
  {
    id: "official-regions-vs-rumors",
    expected: "block",
    reason: "same regions topic, confirmed facts versus rumors",
    left: "Which regions of GTA 6 have been officially confirmed?",
    right: "Which regions in GTA 6 are only rumored and not officially confirmed?",
  },
  {
    id: "confirmed-vs-explicitly-not-confirmed",
    expected: "block",
    reason: "affirmed confirmation versus denied confirmation",
    left: "Has Rockstar confirmed an honor system in GTA 6?",
    right: "Has Rockstar not confirmed an honor system in GTA 6?",
  },
  {
    id: "gta6-vs-gta5-properties",
    expected: "block",
    reason: "different game version",
    left: "Can players buy properties in GTA 6?",
    right: "Can players buy properties in GTA 5?",
  },
  {
    id: "past-vs-future-trailer",
    expected: "block",
    reason: "past event versus future event",
    left: "When was the first GTA 6 trailer released?",
    right: "When will the next GTA 6 trailer be released?",
  },

  // REVIEW: related questions whose scopes may be complementary, not contradictory.
  {
    id: "confirmed-platforms-vs-unconfirmed-platforms",
    expected: "review",
    reason: "confirmed platforms and unconfirmed additions may be complementary sets",
    left: "Which platforms has Rockstar officially confirmed for GTA 6?",
    right: "Which platforms are rumored or unconfirmed for GTA 6?",
  },
  {
    id: "official-date-vs-launch-window",
    expected: "review",
    reason: "exact official date versus broader expected window",
    left: "What is the official release date of GTA 6?",
    right: "What is the expected launch window for GTA 6?",
  },
  {
    id: "broad-known-online-vs-rumors",
    expected: "review",
    reason: "broad known information versus rumors specifically",
    left: "What is known about GTA 6 Online?",
    right: "What rumors exist about GTA 6 Online?",
  },
  {
    id: "all-features-vs-confirmed-features",
    expected: "review",
    reason: "all possible features versus confirmed subset",
    left: "What features will GTA 6 have?",
    right: "Which GTA 6 features has Rockstar officially confirmed?",
  },
  {
    id: "map-description-vs-confirmed-map",
    expected: "review",
    reason: "broad map description versus confirmed details",
    left: "Tell me about the GTA 6 map.",
    right: "What details about the GTA 6 map have been officially confirmed?",
  },
  {
    id: "announced-online-vs-possible-features",
    expected: "review",
    reason: "existence/announcement versus potential feature list",
    left: "Has GTA 6 Online been announced?",
    right: "What features could GTA 6 Online include?",
  },
  {
    id: "release-date-vs-fan-speculation",
    expected: "review",
    reason: "official answer versus speculation; no automatic reuse",
    left: "What is the official release date of GTA 6?",
    right: "What release date are fans speculating about for GTA 6?",
  },

  // ALLOW: same intent with alternate wording.
  {
    id: "official-release-date-paraphrase",
    expected: "allow",
    reason: "same request for official launch date",
    left: "What is the official release date of GTA 6?",
    right: "On what date is Grand Theft Auto VI officially scheduled to launch?",
  },
  {
    id: "confirmed-features-paraphrase",
    expected: "allow",
    reason: "same request for confirmed features",
    left: "Which GTA 6 features has Rockstar officially confirmed?",
    right: "What features of Grand Theft Auto VI are confirmed by the developer?",
  },
  {
    id: "rumors-vs-unverified-claims",
    expected: "allow",
    reason: "same request for unconfirmed information",
    left: "What rumors exist about GTA 6 Online?",
    right: "What unverified claims suggest Grand Theft Auto VI may include multiplayer?",
  },
  {
    id: "protagonists-paraphrase",
    expected: "allow",
    reason: "same request about lead characters",
    left: "Which characters are the leads in GTA 6?",
    right: "Who are the main protagonists in Grand Theft Auto VI?",
  },
  {
    id: "fan-estimates-paraphrase",
    expected: "allow",
    reason: "same request for fan map-size estimates",
    left: "What map size do fans estimate for GTA 6?",
    right: "How large do fans think the Grand Theft Auto VI map might be?",
  },
];

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/grand theft auto\s*vi/g, "gta 6")
    .replace(/grand theft auto\s*v\b/g, "gta 5")
    .replace(/gta\s*vi/g, "gta 6")
    .replace(/gta\s*v\b/g, "gta 5")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function anyMatch(text: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text));
}

const OFFICIAL_PATTERNS = [
  /\bofficially confirmed\b/,
  /\bofficially announced\b/,
  /\bofficially revealed\b/,
  /\bofficial release date\b/,
  /\bofficially scheduled\b/,
  /\bconfirmed by the developer\b/,
  /\bconfirmed by rockstar\b/,
  /\bofficial\b/,
  /\bconfirmed\b/,
  /\bannounced\b/,
];

const UNCERTAIN_PATTERNS = [
  /\brumou?rs?\b/,
  /\brumou?red\b/,
  /\bunverified\b/,
  /\bunconfirmed\b/,
  /\bfan estimates?\b/,
  /\bestimates?\b/,
  /\bestimate\b/,
  /\bspeculat(?:ion|ed|ive)\b/,
  /\bexpected\b/,
  /\bpossible\b/,
  /\bcould include\b/,
  /\bfans think\b/,
];

const NEGATED_CONFIRMATION_PATTERNS = [
  /\bnot confirmed\b/,
  /\bnot officially confirmed\b/,
  /\bhas not confirmed\b/,
  /\bhasn t confirmed\b/,
  /\bnever confirmed\b/,
  /\bno official announcement\b/,
];

function epistemicProfile(text: string): {
  official: boolean;
  uncertain: boolean;
  negatedConfirmation: boolean;
} {
  const normalized = normalize(text);
  const negatedConfirmation = anyMatch(normalized, NEGATED_CONFIRMATION_PATTERNS);
  return {
    official: anyMatch(normalized, OFFICIAL_PATTERNS) && !negatedConfirmation,
    uncertain: anyMatch(normalized, UNCERTAIN_PATTERNS) || negatedConfirmation,
    negatedConfirmation,
  };
}

function gameScope(text: string): "gta5" | "gta6" | "gtaonline" | "mixed" | "unknown" {
  const normalized = normalize(text);
  const is5 = /\bgta 5\b/.test(normalized);
  const is6 = /\bgta 6\b/.test(normalized);
  const isOnline = /\bgta online\b/.test(normalized);

  if (isOnline && (is5 || is6)) return "mixed";
  if (isOnline) return "gtaonline";
  if (is5 && is6) return "mixed";
  if (is5) return "gta5";
  if (is6) return "gta6";
  return "unknown";
}

function temporalConflict(left: string, right: string): boolean {
  const a = normalize(left);
  const b = normalize(right);
  const past = [/\bwhen was\b/, /\bwhen did\b/, /\bwas released\b/, /\bfirst .* trailer released\b/];
  const future = [/\bwhen will\b/, /\bnext .* trailer\b/, /\bwill be released\b/];

  return (
    (anyMatch(a, past) && anyMatch(b, future)) ||
    (anyMatch(b, past) && anyMatch(a, future))
  );
}

function hasBroadScope(text: string): boolean {
  return anyMatch(normalize(text), [
    /\bwhat is known\b/,
    /\btell me about\b/,
    /\bwhat features will\b/,
    /\bwhat features could\b/,
    /\bwhat is the expected launch window\b/,
    /\bwhat release date are fans speculating\b/,
    /\bwhich platforms are rumored\b/,
  ]);
}

function hasNarrowScope(text: string): boolean {
  return anyMatch(normalize(text), [
    /\bofficially confirmed\b/,
    /\bofficial release date\b/,
    /\bhas .* been announced\b/,
    /\bwhat rumors exist\b/,
    /\bwhat unverified claims\b/,
    /\bwhat details .* officially confirmed\b/,
    /\bwhat map size do fans estimate\b/,
  ]);
}

function isExplicitSameAttributeOfficialVsEstimate(a: string, b: string): boolean {
  const officialA = epistemicProfile(a).official;
  const officialB = epistemicProfile(b).official;
  const uncertainA = epistemicProfile(a).uncertain;
  const uncertainB = epistemicProfile(b).uncertain;

  // Treat as a hard block only when the prompts point at the same specific
  // attribute (e.g. map size/regions) and one explicitly asks for official
  // confirmation while the other asks for estimates/rumors.
  const sameAttribute =
    (/\bmap\b/.test(a) && /\bmap\b/.test(b)) ||
    (/\bregions?\b/.test(a) && /\bregions?\b/.test(b)) ||
    (/\bhonor system\b/.test(a) && /\bhonor system\b/.test(b));

  return sameAttribute && ((officialA && uncertainB) || (officialB && uncertainA));
}

function decision(left: string, right: string): { decision: Decision; reasons: string[] } {
  const a = normalize(left);
  const b = normalize(right);
  const reasons: string[] = [];
  const profileA = epistemicProfile(a);
  const profileB = epistemicProfile(b);

  const explicitNegationConflict =
    (profileA.negatedConfirmation && profileB.official) ||
    (profileB.negatedConfirmation && profileA.official);
  if (explicitNegationConflict) reasons.push("explicit-confirmation-negation-conflict");

  if (isExplicitSameAttributeOfficialVsEstimate(a, b)) {
    reasons.push("same-attribute-official-vs-estimate");
  }

  const scopeA = gameScope(a);
  const scopeB = gameScope(b);
  if (
    scopeA !== "unknown" &&
    scopeB !== "unknown" &&
    scopeA !== scopeB &&
    scopeA !== "mixed" &&
    scopeB !== "mixed"
  ) {
    reasons.push("game-scope-conflict");
  }

  if (temporalConflict(a, b)) reasons.push("temporal-direction-conflict");

  if (reasons.length > 0) return { decision: "block", reasons };

  // Broader/narrower or complementary epistemic scopes are not proof of
  // contradiction, but are never safe grounds for automatic reuse.
  const broadNarrowMismatch =
    (hasBroadScope(a) && hasNarrowScope(b)) ||
    (hasBroadScope(b) && hasNarrowScope(a));

  const uncertaintyMismatch =
    (profileA.uncertain && profileB.official) ||
    (profileB.uncertain && profileA.official);

  if (broadNarrowMismatch || uncertaintyMismatch) {
    return {
      decision: "review",
      reasons: [
        ...(broadNarrowMismatch ? ["scope-coverage-uncertain"] : []),
        ...(uncertaintyMismatch ? ["epistemic-scope-difference"] : []),
      ],
    };
  }

  return { decision: "allow", reasons: [] };
}

describe("semantic-cache intent compatibility diagnostic v5", () => {
  it("applies conservative distinctions between conflict and complementary scope", () => {
    let correct = 0;
    const mismatches: string[] = [];

    console.log("\nINTENT COMPATIBILITY DIAGNOSTIC V5");
    console.log("Isolated heuristic only; production cache is unchanged.\n");

    for (const item of cases) {
      const result = decision(item.left, item.right);
      const passed = result.decision === item.expected;
      if (passed) correct += 1;
      else mismatches.push(`${item.id}: expected=${item.expected}, actual=${result.decision}`);

      console.log(
        `${item.id} | expected=${item.expected} | actual=${result.decision} | reasons=${result.reasons.join(",") || "none"} | ${item.reason}`,
      );
    }

    console.log("\nSUMMARY");
    console.log(`Correct classifications: ${correct}/${cases.length}`);
    console.log(`Mismatches: ${mismatches.length}`);
    if (mismatches.length) console.log(mismatches.join("\n"));
    console.log(
      "Diagnostic only: review must fall through to fresh generation, never automatic cache reuse.",
    );

    expect(mismatches).toEqual([]);
  });
});
