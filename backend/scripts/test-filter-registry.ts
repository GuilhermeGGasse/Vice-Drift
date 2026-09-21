import { checkGta6Relevance } from "../services/ingestion/relevance.js";
import { checkEditorialValue } from "../services/ingestion/editorial-value.js";

const cases = [
  {
    title:
      "GTA 6 Limited-Edition DualSense Controllers Are On The Way",
    summary:
      "Sony announced special GTA 6-themed controllers.",
  },

  {
    title:
      "GTA 6 Gets New Gameplay Trailer",
    summary:
      "Rockstar released new gameplay footage showing several mechanics.",
  },

  {
    title:
      "PlayStation State Of Play September 2026",
    summary:
      "The event mentioned GTA 6 among many other games.",
  },
];

for (const item of cases) {
  const relevance = checkGta6Relevance(
    item.title,
    item.summary
  );

  let finalStatus:
    | "accepted"
    | "rejected";

  let reason: string;

  if (!relevance.relevant) {
    finalStatus = "rejected";
    reason =
      `relevance:${relevance.reason}`;
  } else {
    const editorial =
      checkEditorialValue(
        item.title,
        item.summary
      );

    if (!editorial.valuable) {
      finalStatus = "rejected";
      reason =
        `editorial:${editorial.reason}`;
    } else {
      finalStatus = "accepted";
      reason =
        `relevance:${relevance.reason};` +
        `editorial:${editorial.reason}`;
    }
  }

  console.log(
    "\n================================"
  );

  console.log("Título:", item.title);
  console.log("Status final:", finalStatus);
  console.log("Reason:", reason);
}