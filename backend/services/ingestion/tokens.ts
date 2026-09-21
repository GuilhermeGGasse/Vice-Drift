//services/ingestion/tokens.ts
import { encoding_for_model } from 'tiktoken';

const encoder = encoding_for_model('text-embedding-3-small');

export function countTokens(text: string): number {
  return encoder.encode(text).length;
}