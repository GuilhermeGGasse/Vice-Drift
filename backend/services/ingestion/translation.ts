//services/ingestion/translation.ts
import OpenAI from "openai";

import { env } from "../../src/config/env.js";

const openai = new OpenAI({
  apiKey: env.OPENAI_API_KEY,
});

export async function translateToEnglish(
  text: string,
  sourceLanguage: string
): Promise<string> {
  if (sourceLanguage.startsWith("en")) {
    return text;
  }

  const response = await openai.responses.create({
    model: "gpt-4.1-mini",
    input: `
Translate the following text from ${sourceLanguage} into natural English.

Requirements:
- Preserve all factual information.
- Do not summarize.
- Do not add information.
- Preserve names, numbers, places and game terminology accurately.
- Return only the translated text.

TEXT:
${text}
`,
  });

  return response.output_text.trim();
}