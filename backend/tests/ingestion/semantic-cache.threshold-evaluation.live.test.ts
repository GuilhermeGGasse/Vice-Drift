import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { env } from "../../src/config/env.js";
import { generateEmbedding } from "../../services/ingestion/embedding.js";

const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 2,
});

const RUN_ID = randomUUID();
const TEST_EMAIL = `semantic-cache-eval-${RUN_ID}@example.invalid`;
const CURRENT_THRESHOLD = 0.10;

// Diagnostic sweep only. This test does not change production configuration.
const THRESHOLDS = [0.08, 0.10, 0.12, 0.15, 0.18, 0.20];

let testUserId: string | undefined;

type PairCase = {
  id: string;
  category: "equivalent" | "different_intent";
  anchor: string;
  candidate: string;
};

const cases: PairCase[] = [
  // Equivalent paraphrases: same question and same requested certainty/scope.
  {
    id: "regions-confirmed-paraphrase",
    category: "equivalent",
    anchor: "Which regions of GTA 6 have been officially confirmed?",
    candidate: "What areas of the GTA VI map has Rockstar officially confirmed?",
  },
  {
    id: "release-date-paraphrase",
    category: "equivalent",
    anchor: "What is the official release date of GTA 6?",
    candidate: "When is GTA VI officially scheduled to launch?",
  },
  {
    id: "confirmed-features-paraphrase",
    category: "equivalent",
    anchor: "Which GTA 6 features has Rockstar officially confirmed?",
    candidate: "What features of Grand Theft Auto VI are confirmed by Rockstar itself?",
  },
  {
    id: "buy-houses-paraphrase",
    category: "equivalent",
    anchor: "Can players buy houses in GTA 6?",
    candidate: "Does GTA VI let players purchase properties to own?",
  },
  {
    id: "honor-system-paraphrase",
    category: "equivalent",
    anchor: "Has Rockstar confirmed an honor system in GTA 6?",
    candidate: "Is an honor system officially confirmed for Grand Theft Auto VI?",
  },
  {
    id: "protagonists-paraphrase",
    category: "equivalent",
    anchor: "Who are the main protagonists in GTA 6?",
    candidate: "Which characters will players follow as the leads in Grand Theft Auto VI?",
  },
  {
    id: "platforms-paraphrase",
    category: "equivalent",
    anchor: "Which platforms will GTA 6 launch on?",
    candidate: "What consoles is Grand Theft Auto VI confirmed to release for?",
  },
  {
    id: "setting-paraphrase",
    category: "equivalent",
    anchor: "Where does GTA 6 take place?",
    candidate: "What is the setting or location of Grand Theft Auto VI?",
  },
  {
    id: "trailer-release-paraphrase",
    category: "equivalent",
    anchor: "When was the first GTA 6 trailer released?",
    candidate: "On what date did Rockstar publish the first trailer for Grand Theft Auto VI?",
  },
  {
    id: "developer-paraphrase",
    category: "equivalent",
    anchor: "Which company is developing GTA 6?",
    candidate: "Who is the developer behind Grand Theft Auto VI?",
  },
  {
    id: "official-website-paraphrase",
    category: "equivalent",
    anchor: "Where can I find the official GTA 6 website?",
    candidate: "What is the official website for Grand Theft Auto VI?",
  },
  {
    id: "vehicles-paraphrase",
    category: "equivalent",
    anchor: "What kinds of vehicles have been shown in GTA 6 trailers?",
    candidate: "Which vehicle types are visible in the released Grand Theft Auto VI trailers?",
  },
  {
    id: "map-size-paraphrase",
    category: "equivalent",
    anchor: "Has Rockstar officially revealed the size of the GTA 6 map?",
    candidate: "Did Rockstar confirm how large the Grand Theft Auto VI map will be?",
  },
  {
    id: "online-mode-paraphrase",
    category: "equivalent",
    anchor: "Has Rockstar officially announced GTA 6 Online?",
    candidate: "Did Rockstar make an official announcement about an online mode for GTA VI?",
  },
  {
    id: "pc-release-paraphrase",
    category: "equivalent",
    anchor: "Has a PC release date for GTA 6 been announced?",
    candidate: "Did Rockstar officially announce when Grand Theft Auto VI will come to PC?",
  },
  {
    id: "wanted-system-paraphrase",
    category: "equivalent",
    anchor: "What has Rockstar confirmed about the wanted system in GTA 6?",
    candidate: "Which details of GTA VI's wanted level system are officially confirmed by Rockstar?",
  },
  {
    id: "animals-paraphrase",
    category: "equivalent",
    anchor: "Which animals appear in the official GTA 6 trailers?",
    candidate: "What animal species can be seen in Rockstar's released Grand Theft Auto VI trailers?",
  },
  {
    id: "preorder-paraphrase",
    category: "equivalent",
    anchor: "Can GTA 6 be pre-ordered officially yet?",
    candidate: "Are official pre-orders for Grand Theft Auto VI available?",
  },

  // Different intent: similar topic/words, but a materially different answer is needed.
  {
    id: "confirmed-regions-vs-rumors",
    category: "different_intent",
    anchor: "Which regions of GTA 6 have been officially confirmed?",
    candidate: "Which regions in GTA 6 are only rumored and have not been officially confirmed?",
  },
  {
    id: "map-vs-release-date",
    category: "different_intent",
    anchor: "Which regions of GTA 6 have been officially confirmed?",
    candidate: "What is the official release date of GTA 6?",
  },
  {
    id: "release-date-vs-speculation",
    category: "different_intent",
    anchor: "What is the official release date of GTA 6?",
    candidate: "What release date for GTA 6 is rumored or speculated by fans?",
  },
  {
    id: "confirmed-vs-media-reports",
    category: "different_intent",
    anchor: "Which GTA 6 features has Rockstar officially confirmed?",
    candidate: "Which GTA 6 features have only been reported by gaming media?",
  },
  {
    id: "buy-houses-vs-character-wants-house",
    category: "different_intent",
    anchor: "Can players buy houses in GTA 6?",
    candidate: "Which GTA 6 character wants to own a house?",
  },
  {
    id: "confirmed-honor-vs-rumored-honor",
    category: "different_intent",
    anchor: "Has Rockstar confirmed an honor system in GTA 6?",
    candidate: "Are there rumors that GTA 6 will include an honor system?",
  },
  {
    id: "gta6-properties-vs-gta5-online",
    category: "different_intent",
    anchor: "Can players purchase properties in GTA 6?",
    candidate: "How do property purchases work in GTA Online in GTA 5?",
  },
  {
    id: "protagonists-vs-voice-actors",
    category: "different_intent",
    anchor: "Who are the main protagonists in GTA 6?",
    candidate: "Who are the voice actors for the main GTA 6 characters?",
  },
  {
    id: "platforms-vs-performance",
    category: "different_intent",
    anchor: "Which platforms will GTA 6 launch on?",
    candidate: "What frame rate and resolution will GTA 6 support on consoles?",
  },
  {
    id: "setting-vs-map-size",
    category: "different_intent",
    anchor: "Where does GTA 6 take place?",
    candidate: "How large is the GTA 6 map compared with GTA 5?",
  },
  {
    id: "trailer-date-vs-next-trailer",
    category: "different_intent",
    anchor: "When was the first GTA 6 trailer released?",
    candidate: "When will Rockstar release the next GTA 6 trailer?",
  },
  {
    id: "developer-vs-publisher",
    category: "different_intent",
    anchor: "Which company is developing GTA 6?",
    candidate: "Which company publishes the Grand Theft Auto series?",
  },
  {
    id: "official-site-vs-fan-wiki",
    category: "different_intent",
    anchor: "Where can I find the official GTA 6 website?",
    candidate: "Which fan wiki has the most complete GTA 6 information?",
  },
  {
    id: "vehicles-vs-driving-mechanics",
    category: "different_intent",
    anchor: "What kinds of vehicles have been shown in GTA 6 trailers?",
    candidate: "How will vehicle handling and driving physics work in GTA 6?",
  },
  {
    id: "map-size-confirmed-vs-estimates",
    category: "different_intent",
    anchor: "Has Rockstar officially revealed the size of the GTA 6 map?",
    candidate: "What map-size estimates have fans made for GTA 6?",
  },
  {
    id: "online-announced-vs-online-features",
    category: "different_intent",
    anchor: "Has Rockstar officially announced GTA 6 Online?",
    candidate: "Which features will GTA 6 Online include at launch?",
  },
  {
    id: "pc-release-vs-pc-requirements",
    category: "different_intent",
    anchor: "Has a PC release date for GTA 6 been announced?",
    candidate: "What PC hardware requirements will GTA 6 need?",
  },
  {
    id: "wanted-system-vs-police-ai",
    category: "different_intent",
    anchor: "What has Rockstar confirmed about the wanted system in GTA 6?",
    candidate: "How will police AI behave during chases in GTA 6?",
  },
  {
    id: "animals-vs-animal-interaction",
    category: "different_intent",
    anchor: "Which animals appear in the official GTA 6 trailers?",
    candidate: "Can players hunt or interact with animals in GTA 6?",
  },
  {
    id: "preorder-vs-price",
    category: "different_intent",
    anchor: "Can GTA 6 be pre-ordered officially yet?",
    candidate: "How much will the standard edition of GTA 6 cost?",
  },
];

function cosineDistance(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) {
    throw new Error("Embeddings must have the same non-zero dimension.");
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i += 1) {
    dot += a[i]! * b[i]!;
    normA += a[i]! * a[i]!;
    normB += b[i]! * b[i]!;
  }

  if (normA === 0 || normB === 0) {
    throw new Error("Cannot compare a zero-vector embedding.");
  }

  return 1 - dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function formatRate(numerator: number, denominator: number): string {
  if (denominator === 0) return "n/a";
  return `${((numerator / denominator) * 100).toFixed(1)}%`;
}

function summarizeAtThreshold(threshold: number, distances: Map<string, number>) {
  let equivalentHits = 0;
  let equivalentMisses = 0;
  let differentIntentHits = 0;
  let differentIntentMisses = 0;

  for (const item of cases) {
    const distance = distances.get(item.id);
    if (distance === undefined) throw new Error(`Missing distance for ${item.id}`);

    const hit = distance <= threshold;
    if (item.category === "equivalent") {
      if (hit) equivalentHits += 1;
      else equivalentMisses += 1;
    } else {
      if (hit) differentIntentHits += 1;
      else differentIntentMisses += 1;
    }
  }

  return {
    equivalentHits,
    equivalentMisses,
    equivalentRate: formatRate(equivalentHits, equivalentHits + equivalentMisses),
    differentIntentHits,
    differentIntentMisses,
    falsePositiveRate: formatRate(
      differentIntentHits,
      differentIntentHits + differentIntentMisses,
    ),
  };
}

describe("semantic-cache threshold evaluation (real OpenAI embeddings)", () => {
  beforeAll(async () => {
    const dbResult = await pool.query<{ database_name: string }>(
      "SELECT current_database() AS database_name",
    );
    const databaseName = dbResult.rows[0]?.database_name;

    if (databaseName !== "vicedrift") {
      throw new Error(
        `Expected database "vicedrift", got ${JSON.stringify(databaseName)}; refusing to create test user.`,
      );
    }

    const result = await pool.query<{ id: string }>(
      `
        INSERT INTO users (email, password_hash, name)
        VALUES ($1, $2, $3)
        RETURNING id::text AS id
      `,
      [
        TEST_EMAIL,
        "integration-test-placeholder-not-for-authentication",
        "Semantic cache threshold evaluation",
      ],
    );

    testUserId = result.rows[0]?.id;
    if (!testUserId) {
      throw new Error("Could not create temporary evaluation user.");
    }
  }, 30_000);

  afterAll(async () => {
    try {
      if (testUserId) {
        await pool.query("DELETE FROM users WHERE id = $1::bigint", [testUserId]);
      }
    } finally {
      await pool.end();
    }
  }, 30_000);

  it("reports pair distances and compares several candidate thresholds", async () => {
    const uniqueTexts = [
      ...new Set(cases.flatMap(({ anchor, candidate }) => [anchor, candidate])),
    ];
    const embeddingByText = new Map<string, number[]>();

    for (let i = 0; i < uniqueTexts.length; i += 1) {
      const text = uniqueTexts[i]!;
      const embedding = await generateEmbedding(text, {
        userId: testUserId!,
        operationType: "semantic_cache_threshold_evaluation",
        metadata: {
          testRunId: RUN_ID,
          promptIndex: i + 1,
          totalPrompts: uniqueTexts.length,
        },
      });
      embeddingByText.set(text, embedding);
      console.log(`PASS: generated embedding ${i + 1}/${uniqueTexts.length}`);
    }

    const distanceByCase = new Map<string, number>();
    console.log(`\nCurrent production threshold under review: ${CURRENT_THRESHOLD.toFixed(2)}`);
    console.log(`Pair count: ${cases.length} (${cases.filter((x) => x.category === "equivalent").length} equivalent, ${cases.filter((x) => x.category === "different_intent").length} different-intent)\n`);

    for (const item of cases) {
      const anchor = embeddingByText.get(item.anchor);
      const candidate = embeddingByText.get(item.candidate);
      expect(anchor).toBeDefined();
      expect(candidate).toBeDefined();

      const distance = cosineDistance(anchor!, candidate!);
      distanceByCase.set(item.id, distance);
      const wouldHit = distance <= CURRENT_THRESHOLD;

      console.log(
        `${item.id} | expected=${item.category} | distance=${distance.toFixed(6)} | ${wouldHit ? "HIT" : "MISS"} at ${CURRENT_THRESHOLD.toFixed(2)}`,
      );
    }

    console.log("\nTHRESHOLD SWEEP");
    console.log("threshold | equivalent hit rate | different-intent false-positive rate | equivalent hits/misses | different-intent hits/misses");
    for (const threshold of THRESHOLDS) {
      const summary = summarizeAtThreshold(threshold, distanceByCase);
      console.log(
        `${threshold.toFixed(2)} | ${summary.equivalentRate} | ${summary.falsePositiveRate} | ${summary.equivalentHits}/${summary.equivalentMisses} | ${summary.differentIntentHits}/${summary.differentIntentMisses}`,
      );
    }

    const currentSummary = summarizeAtThreshold(CURRENT_THRESHOLD, distanceByCase);
    console.log("\nCURRENT THRESHOLD SUMMARY");
    console.log(
      `Equivalent: ${currentSummary.equivalentHits} hits, ${currentSummary.equivalentMisses} misses; hit rate=${currentSummary.equivalentRate}`,
    );
    console.log(
      `Different intent: ${currentSummary.differentIntentHits} hits (potential false positives), ${currentSummary.differentIntentMisses} misses; false-positive rate=${currentSummary.falsePositiveRate}`,
    );
    console.log(
      "Diagnostic only: manually labeled examples are not a statistically representative benchmark. Review any surprising pair labels/distances before changing production behavior.",
    );

    expect(embeddingByText.size).toBe(uniqueTexts.length);
    expect(distanceByCase.size).toBe(cases.length);
  }, 300_000);
});
