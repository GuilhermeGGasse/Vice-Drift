import { generateEmbedding } from "../../services/ingestion/embedding.js";

import {
  searchSimilarEmbeddings,
  type SearchResult,
} from "../../services/ingestion/db.js";

import type { RetrievedContext } from "../types/context.js";

import type {
  RetrieveContextInput,
  RetrieveContextResult,
} from "./rag.types.js";

const MIN_RELEVANCE = 0.3;

function mapSearchResultToContext(
  result: SearchResult,
): RetrievedContext {
  return {
    id: result.id,
    sourceType: result.sourceType,
    content: result.content,
    metadata: result.metadata,
    relevance: 1 - result.distance,
  };
}

export async function retrieveContext(
  input: RetrieveContextInput,
): Promise<RetrieveContextResult> {
  const query = input.query.trim();

  if (!query) {
    return [];
  }

  const topK = input.topK ?? 5;
  const queryEmbedding = await generateEmbedding(
    query,
    input.userId
      ? {
          userId: input.userId,
          operationType: "rag_query_embedding",
          metadata: {
            sourceType: input.sourceType ?? "all",
          },
        }
      : undefined,
  );

  const results = await searchSimilarEmbeddings(
    queryEmbedding,
    topK,
    input.sourceType,
  );

  return results
    .map(mapSearchResultToContext)
    .filter((context) => context.relevance >= MIN_RELEVANCE);
}


/*import { generateEmbedding } from "../../services/ingestion/embedding.js";

import {
  searchSimilarEmbeddings,
  type SearchResult,
} from "../../services/ingestion/db.js";

import type { RetrievedContext } from "../types/context.js";

import type {
  RetrieveContextInput,
  RetrieveContextResult,
} from "./rag.types.js";

const MIN_RELEVANCE = 0.3;

function mapSearchResultToContext(
  result: SearchResult
): RetrievedContext {
  return {
    id: result.id,
    sourceType: result.sourceType,
    content: result.content,
    metadata: result.metadata,
    relevance: 1 - result.distance,
  };
}

export async function retrieveContext(
  input: RetrieveContextInput
): Promise<RetrieveContextResult> {
  const query = input.query.trim();

  if (!query) {
    return [];
  }

  const topK = input.topK ?? 5;

  const queryEmbedding = await generateEmbedding(query);

  const results = await searchSimilarEmbeddings(
    queryEmbedding,
    topK,
    input.sourceType
  );

  return results
    .map(mapSearchResultToContext)
    .filter(
      (context) =>
        context.relevance >= MIN_RELEVANCE
    );
}*/