import OpenAI from "openai";

import { env } from "../../src/config/env.js";

export type WebDiscoveryClassification =
  | "in_domain"
  | "out_of_domain"
  | "ambiguous";

export interface WebDiscoveryClassificationInput {
  title: string;
  description: string;
  url: string;
}

export interface WebDiscoveryClassificationResult {
  decision: WebDiscoveryClassification;
  reason: string;
}

const openai = new OpenAI({
  apiKey: env.OPENAI_API_KEY,
});

export async function classifyWebDiscoveryReview(
  input: WebDiscoveryClassificationInput
): Promise<WebDiscoveryClassificationResult> {
  const response = await openai.responses.create({
    model: "gpt-4.1-mini",

    instructions: `
You are a classification component inside ViceDrift.

ViceDrift's knowledge base is specifically about Grand Theft Auto VI (GTA 6).

Your task is to decide whether a web page discovered from a trusted source
is sufficiently likely to concern Grand Theft Auto VI that it is worth
fetching and scraping the full page.

Classify into exactly one of:

in_domain
- The title or description provides reasonable evidence that the page is about
  Grand Theft Auto VI, GTA 6, its announcements, trailers, characters, world,
  gameplay, release, editions, soundtrack, marketing, or directly related
  official material.

out_of_domain
- The metadata clearly concerns another game, GTA Online, Grand Theft Auto V,
  Red Dead Redemption, unrelated merchandise, unrelated company news, or
  another subject.

ambiguous
- The metadata is insufficient to determine whether the page concerns GTA VI.

Rules:
- Do not assume that generic "Grand Theft Auto", "Vice City", "Rockstar",
  "Trailer", or similar terms mean GTA VI.
- Do not infer GTA VI solely because the page came from Rockstar Games.
- Use only the supplied title, description, and URL.
- This is a pre-scrape decision, not fact checking.
- When evidence is insufficient, choose ambiguous.
- Return exactly:

DECISION: <in_domain|out_of_domain|ambiguous>
REASON: <brief reason>
`.trim(),

    input: `
TITLE:
${input.title || "(missing)"}

DESCRIPTION:
${input.description || "(missing)"}

URL:
${input.url}
`.trim(),
  });

  const output = response.output_text.trim();

  const decisionMatch = output.match(
    /DECISION:\s*(in_domain|out_of_domain|ambiguous)/i
  );

  const reasonMatch = output.match(
    /REASON:\s*(.+)/i
  );

  if (!decisionMatch) {
    throw new Error(
      `Invalid web discovery classification response: ${output}`
    );
  }

  return {
    decision:
      decisionMatch[1].toLowerCase() as WebDiscoveryClassification,

    reason:
      reasonMatch?.[1]?.trim() ||
      "No reason provided.",
  };
}