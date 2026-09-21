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
      "New details about fishing, hunting, animal inspection, and progression systems.",
    expected: true,
  },

  {
    title:
      "GTA 6 NPCs Will Notice If You’re Carrying A Weapon In Public",
    summary:
      "New information about NPC reactions and weapons in public.",
    expected: true,
  },

  {
    title:
      "GTA 6 Limited-Edition DualSense Controllers Are On The Way",
    summary:
      "Sony announced special GTA 6-themed controllers in black and white.",
    expected: false,
  },

  {
    title:
      "GTA 6 Merchandise Collection Includes New Shirts And Hoodies",
    summary:
      "A new merchandise collection is available for preorder.",
    expected: false,
  },

  {
    title:
      "GTA 6 Gets A New Trailer",
    summary:
      "Rockstar released new footage.",
    expected: true,
  },

  {
    title:
      "GTA 6 Launches November 19",
    summary:
      "Rockstar confirmed the release date for PS5 and Xbox Series X|S.",
    expected: true,
  },

  {
    title:
      "GTA 6 Bundle Goes On Sale",
    summary:
      "A promotional bundle is available at a discount.",
    expected: false,
  },

  {
    title:
      "GTA 6 Online Could Struggle To Pull Players Away From GTA Online",
    summary:
      "Discussion about Rockstar's future online strategy.",
    expected: true,
  },
];

for (const testCase of cases) {
  const result = checkEditorialValue(
    testCase.title,
    testCase.summary
  );

  console.log(
    "\n================================"
  );

  console.log(
    "Título:",
    testCase.title
  );

  console.log(
    "Esperado:",
    testCase.expected
  );

  console.log(
    "Resultado:",
    result
  );

  console.log(
    "PASSOU:",
    result.valuable ===
      testCase.expected
  );
}