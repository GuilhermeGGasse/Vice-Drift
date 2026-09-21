//services/ingestion/chunking.ts
import { encoding_for_model } from "tiktoken";
import { countTokens } from "./tokens.js";

const encoder = encoding_for_model(
  "text-embedding-3-small"
);

interface Chunk {
  text: string;
  index: number;
}

function splitByTokenSize(
  text: string,
  targetTokens: number,
  overlapTokens: number
): string[] {
  const tokens = encoder.encode(text);
  const chunks: string[] = [];

  let start = 0;

  while (start < tokens.length) {
    const end = Math.min(
      start + targetTokens,
      tokens.length
    );

    const chunkTokens = tokens.slice(start, end);

    const decodedText = new TextDecoder().decode(
      encoder.decode(chunkTokens)
    );

    chunks.push(decodedText);

    if (end === tokens.length) {
      break;
    }

    start = end - overlapTokens;
  }

  return chunks;
}

export function chunkText(
  text: string,
  targetTokens = 500,
  overlapTokens = 50
): Chunk[] {
  const paragraphs = text
    .split(/\n\s*\n/)
    .filter((p) => p.trim().length > 0);

  const chunks: Chunk[] = [];
  let buffer = "";

  for (const paragraph of paragraphs) {
    if (countTokens(paragraph) > targetTokens) {
      if (buffer) {
        chunks.push({
          text: buffer,
          index: chunks.length,
        });

        buffer = "";
      }

      const subChunks = splitByTokenSize(
        paragraph,
        targetTokens,
        overlapTokens
      );

      for (const subChunkText of subChunks) {
        chunks.push({
          text: subChunkText,
          index: chunks.length,
        });
      }

      continue;
    }

    const candidate = buffer
      ? `${buffer}\n\n${paragraph}`
      : paragraph;

    if (countTokens(candidate) > targetTokens) {
      if (buffer) {
        chunks.push({
          text: buffer,
          index: chunks.length,
        });
      }

      buffer = paragraph;
    } else {
      buffer = candidate;
    }
  }

  if (buffer) {
    chunks.push({
      text: buffer,
      index: chunks.length,
    });
  }

  return chunks;
}