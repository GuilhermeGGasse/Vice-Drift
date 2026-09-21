import { checkGta6Relevance } from "../services/ingestion/relevance.js";

const samples = [
  {
    title: "GTA 6 NPCs Will Notice If You’re Carrying A Weapon In Public",
    summary: "New details about Grand Theft Auto VI.",
  },
  {
    title: "Rockstar Devs Thought GTA Online Would Flop",
    summary: "A former Rockstar developer discusses GTA Online.",
  },
  {
    title: "Microsoft Announces Big Changes to Xbox Cloud Gaming",
    summary: "New monthly hour limits are coming.",
  },
  {
    title: "Grand Theft Auto VI Gets New Gameplay Details",
    summary: "",
  },
  {
    title: "Rockstar Games Shares New Details",
    summary: "The studio discusses one of its upcoming projects.",
  },
  {
    title:
      "PlayStation State Of Play September 2026: All The Biggest Announcements, Games, And Trailers",
    summary:
      "The event included many games and also mentioned GTA 6 among other announcements.",
  },
];

for (const sample of samples) {
  const result = checkGta6Relevance(
    sample.title,
    sample.summary
  );

  console.log("\n================================");
  console.log("Título:", sample.title);
  console.log("Resumo:", sample.summary);
  console.log("Resultado:", result);
}

const cases = [
  {
    title:
      "GTA 6 NPCs Will Notice If You’re Carrying A Weapon In Public",
    summary:
      "New details about Grand Theft Auto VI.",
    expected: true,
  },

  {
    title:
      "Grand Theft Auto VI Gets New Gameplay Details",
    summary: "",
    expected: true,
  },

  {
    title:
      "Lucia And Jason Get New Gameplay Details",
    summary:
      "Rockstar North discusses Vice City and Leonida.",
    expected: true,
  },

  {
    title:
      "PlayStation State Of Play September 2026",
    summary:
      "The event also included GTA 6.",
    expected: false,
  },

  {
    title:
      "Rockstar Devs Thought GTA Online Would Flop",
    summary:
      "A former Rockstar developer discusses GTA Online.",
    expected: false,
  },

  {
    title:
      "Vice City Stories Is Still Worth Playing",
    summary:
      "A retrospective about the classic game.",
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
      "Microsoft Announces Xbox Cloud Gaming Changes",
    summary: "",
    expected: false,
  },
];

for (const testCase of cases) {
  const result =
    checkGta6Relevance(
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
    result.relevant ===
    testCase.expected
  );
}