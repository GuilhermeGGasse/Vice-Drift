import type { SourceTier } from "./epistemic-types.js";
import { classifyEvidenceType } from "./epistemic-classification.js";
import { isSourceTier } from "./epistemic-types.js";
import { chunkText } from "./chunking.js";
import { generateEmbedding } from "./embedding.js";
import { insertEmbedding } from "./db.js";
import { translateToEnglish } from "./translation.js";
import { normalizeText } from "./normalize-text.js";

export interface IngestibleArticle {
  source: string;
  sourceTier: SourceTier;
  url: string;
  title: string;
  language: string;
  publishedAt: string;
  content: string;
  status: "verified" | "rumor" | "rejected";
}

const validStatuses = [
  "verified",
  "rumor",
  "rejected",
];

export async function ingestArticle(
  article: IngestibleArticle
): Promise<void> {
  if (
    !article.source?.trim() ||
    !article.url?.trim() ||
    !article.title?.trim() ||
    !article.language?.trim() ||
    !article.publishedAt?.trim() ||
    !article.content?.trim() ||
    !validStatuses.includes(article.status) ||
    !isSourceTier(article.sourceTier)
  ) {
    console.warn(
      `Artigo ignorado por campos obrigatórios ausentes ou inválidos: ${
        article.url ||
        article.title ||
        "artigo desconhecido"
      }`
    );

    return;
  }

  console.log(`\nProcessando: ${article.title}`);
  console.log(`Fonte: ${article.source}`);
  console.log(`Idioma: ${article.language}`);

  const cleanedContent = normalizeText(
    article.content
  );

  const translatedContent =
    await translateToEnglish(
      cleanedContent,
      article.language
    );

  const normalizedContent =
    normalizeText(translatedContent);

  if (!article.language.startsWith("en")) {
    console.log(
      "Tradução para inglês concluída."
    );
  }

  const chunks = chunkText(
    normalizedContent,
    120,
    20
  );

  console.log(
    `Chunks gerados: ${chunks.length}`
  );

  for (const chunk of chunks) {
    const evidenceType = classifyEvidenceType(chunk.text, article.sourceTier);
    const embedding =
      await generateEmbedding(chunk.text);

    await insertEmbedding({
      sourceType: "global-rag",
      content: chunk.text,
      embedding,
      metadata: {
        source: article.source,
        url: article.url,
        title: article.title,
        originalLanguage:
          article.language,
        publishedAt:
          article.publishedAt,
        status: article.status,
        sourceTier: article.sourceTier,
        evidenceType,
        chunkIndex: chunk.index,
      },
    });

    console.log(
      `Chunk ${chunk.index} inserido (${embedding.length} dimensões).`
    );
  }
}