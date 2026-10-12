// services/ingestion/creative/ingest-creative-techniques.ts

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { chunkText } from "../chunking.js";
import { generateEmbedding } from "../embedding.js";
import {
  getCreativeTechniqueEmbeddingState,
  insertCreativeTechniqueEmbeddings,
  type InsertEmbeddingInput,
} from "../db.js";

const FILE_PATH = resolve(
  process.cwd(),
  "services/ingestion/creative/creative-techniques.txt"
);

const SOURCE_TYPE = "creative-rag";

type Difficulty = 1 | 2 | 3;

interface CreativeTechnique {
  technique: string;
  category: string;
  objective: string;
  principle: string;
  structure?: string;
  applications?: string;
  abstractExample?: string;
  difficulty: Difficulty;
}

function parseTechniques(
  content: string
): CreativeTechnique[] {
  const blocks = content
    .split(/\n\s*\n(?=TÉCNICA:)/)
    .map((block) => block.trim())
    .filter(Boolean);

  return blocks.map((block, index) => {
    const technique =
      extractField(block, "TÉCNICA");

    const category =
      extractField(block, "CATEGORIA");

    const objective =
      extractField(block, "OBJETIVO");

    const principle =
      extractField(block, "PRINCÍPIO");

    const structure =
      extractField(block, "ESTRUTURA", false);

    const applications =
      extractField(block, "APLICAÇÕES", false);

    const abstractExample =
      extractField(block, "EXEMPLO ABSTRATO", false);

    const difficultyValue =
      extractField(
        block,
        "DIFICULDADE",
        false
      );

    const difficulty =
      difficultyValue === undefined
        ? 1
        : Number(difficultyValue) as Difficulty;

    if (!technique) {
      throw new Error(
        `Técnica ${index + 1} sem campo TÉCNICA.`
      );
    }

    if (!category) {
      throw new Error(
        `Técnica "${technique}" sem campo CATEGORIA.`
      );
    }

    if (!objective) {
      throw new Error(
        `Técnica "${technique}" sem campo OBJETIVO.`
      );
    }

    if (!principle) {
      throw new Error(
        `Técnica "${technique}" sem campo PRINCÍPIO.`
      );
    }

    if (
      !Number.isInteger(difficulty) ||
      difficulty < 1 ||
      difficulty > 3
    ) {
      throw new Error(
        `Técnica "${technique}" possui DIFICULDADE inválida: ${difficultyValue}`
      );
    }

    return {
      technique,
      category,
      objective,
      principle,
      structure,
      applications,
      abstractExample,
      difficulty,
    };
  });
}

function extractField(
  block: string,
  field: string,
  required = true
): string | undefined {
  const expression = new RegExp(
    `^${escapeRegExp(field)}:\\s*([\\s\\S]*?)(?=\\n[A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-ZÁÉÍÓÚÂÊÔÃÕÇ ]*:\\s*|$)`,
    "mi"
  );

  const match = block.match(expression);

  if (!match) {
    if (required) {
      throw new Error(
        `Campo obrigatório ausente: ${field}`
      );
    }

    return undefined;
  }

  const value = match[1].trim();

  if (!value && required) {
    throw new Error(
      `Campo obrigatório vazio: ${field}`
    );
  }

  return value || undefined;
}

function escapeRegExp(
  value: string
): string {
  return value.replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&"
  );
}

function buildEmbeddingText(
  technique: CreativeTechnique
): string {
  const sections = [
    `TÉCNICA: ${technique.technique}`,
    `CATEGORIA: ${technique.category}`,
    `OBJETIVO: ${technique.objective}`,
    `PRINCÍPIO: ${technique.principle}`,
  ];

  if (technique.structure) {
    sections.push(
      `ESTRUTURA:\n${technique.structure}`
    );
  }

  if (technique.applications) {
    sections.push(
      `APLICAÇÕES:\n${technique.applications}`
    );
  }

  if (technique.abstractExample) {
    sections.push(
      `EXEMPLO ABSTRATO:\n${technique.abstractExample}`
    );
  }

  sections.push(
    `DIFICULDADE: ${technique.difficulty}`
  );

  return sections.join("\n\n");
}


async function ingestCreativeTechniques(): Promise<void> {
  console.log(`Lendo técnicas criativas: ${FILE_PATH}`);

  const fileContent = await readFile(FILE_PATH, "utf8");
  const techniques = parseTechniques(fileContent);

  const techniqueNames = new Set<string>();

  for (const technique of techniques) {
    const key = technique.technique.trim().toLocaleLowerCase();

    if (techniqueNames.has(key)) {
      throw new Error(
        `Técnica duplicada no arquivo: "${technique.technique}".`
      );
    }

    techniqueNames.add(key);
  }

  console.log(`Técnicas encontradas: ${techniques.length}`);

  let insertedTechniques = 0;
  let skippedTechniques = 0;
  let insertedChunks = 0;

  for (const technique of techniques) {
    const text = buildEmbeddingText(technique);
    const chunks = chunkText(text);

    console.log(`\nProcessando: ${technique.technique}`);
    console.log(`Chunks gerados: ${chunks.length}`);

    const state = await getCreativeTechniqueEmbeddingState(
      technique.technique,
      chunks.length
    );

    if (state === "complete") {
      skippedTechniques++;

      console.log(
        `Técnica já ingerida; ignorando: ${technique.technique}`
      );

      continue;
    }

    if (state === "partial") {
      throw new Error(
        `A técnica "${technique.technique}" possui embeddings ` +
          "incompletos. A ingestão foi interrompida."
      );
    }

    const inputs: InsertEmbeddingInput[] = [];

    for (const chunk of chunks) {
      const embedding = await generateEmbedding(chunk.text);

      inputs.push({
        sourceType: SOURCE_TYPE,
        content: chunk.text,
        embedding,
        metadata: {
          knowledgeType: "creative_technique",
          technique: technique.technique,
          category: technique.category,
          difficulty: technique.difficulty,
          techniqueIndex: techniques.indexOf(technique),
          chunkIndex: chunk.index,
          chunkCount: chunks.length,
        },
      });
    }

    const result = await insertCreativeTechniqueEmbeddings(
      technique.technique,
      inputs
    );

    if (result === "already-exists") {
      skippedTechniques++;
      console.log(
        `Técnica inserida por outra execução; ignorando: ${technique.technique}`
      );
      continue;
    }

    insertedTechniques++;
    insertedChunks += chunks.length;

    console.log(
      `${chunks.length} embedding(s) inserido(s) para ${technique.technique}.`
    );
  }

  console.log(
    JSON.stringify({
      event: "creative_techniques_ingestion_completed",
      techniqueCount: techniques.length,
      insertedTechniques,
      skippedTechniques,
      insertedChunks,
    })
  );
}

ingestCreativeTechniques().catch((error) => {
  console.error(
    JSON.stringify(
      {
        event: "creative_techniques_ingestion_failed",
        error:
          error instanceof Error
            ? {
                name: error.name,
                message: error.message,
                stack: error.stack,
              }
            : String(error),
      },
      null,
      2
    )
  );

  process.exit(1);
});