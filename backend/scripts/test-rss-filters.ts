import { checkGta6Relevance } from "../services/ingestion/relevance.js";
import { checkEditorialValue } from "../services/ingestion/editorial-value.js";

const cases = [
  {
    title:
      "GTA 6 Is Completely Changing How You Steal Cars",
    summary:
      "Rockstar is changing carjacking mechanics, trackers, security systems, and vehicle theft.",
    expected: true,
  },

  {
    title:
      "GTA 6 Fishing And Hunting Doesn’t Work Like You Think It Does",
    summary:
      "New details about fishing, hunting and progression systems.",
    expected: true,
  },

  {
    title:
      "GTA 6 Limited-Edition DualSense Controllers Are On The Way",
    summary:
      "Sony announced special GTA 6-themed controllers.",
    expected: false,
  },

  {
    title:
      "PlayStation State Of Play September 2026",
    summary:
      "The event also mentioned GTA 6 among many other games.",
    expected: false,
  },

  {
    title:
      "Rockstar Games Announces Studio Changes",
    summary:
      "The company discusses internal restructuring.",
    expected: false,
  },

  {
    title:
      "GTA 6 Gets A New Trailer",
    summary:
      "Rockstar released new gameplay footage.",
    expected: true,
  },
];

for (const testCase of cases) {
  const relevance =
    checkGta6Relevance(
      testCase.title,
      testCase.summary
    );

  const editorial =
    relevance.relevant
      ? checkEditorialValue(
          testCase.title,
          testCase.summary
        )
      : null;

  const accepted =
    relevance.relevant &&
    editorial !== null &&
    editorial.valuable;

  console.log(
    "\n================================"
  );

  console.log(
    "Título:",
    testCase.title
  );

  console.log(
    "Relevância:",
    relevance
  );

  console.log(
    "Editorial:",
    editorial
  );

  console.log(
    "Aceito final:",
    accepted
  );

  console.log(
    "Esperado:",
    testCase.expected
  );

  console.log(
    "PASSOU:",
    accepted ===
      testCase.expected
  );
}