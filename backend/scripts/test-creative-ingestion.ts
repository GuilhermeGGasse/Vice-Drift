import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const FILE_PATH = resolve(
    process.cwd(),
    "services/ingestion/creative/creative-techniques.txt"
);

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

function escapeRegExp(value: string): string {
    return value.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
    );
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
            extractField(
                block,
                "EXEMPLO ABSTRATO",
                false
            );

        const difficultyValue =
            extractField(
                block,
                "DIFICULDADE",
                false
            );

        const difficulty =
            difficultyValue === undefined
                ? 1
                : Number(difficultyValue);

        if (!technique) {
            throw new Error(
                `Técnica ${index + 1} sem TÉCNICA.`
            );
        }

        if (!category) {
            throw new Error(
                `Técnica "${technique}" sem CATEGORIA.`
            );
        }

        if (!objective) {
            throw new Error(
                `Técnica "${technique}" sem OBJETIVO.`
            );
        }

        if (!principle) {
            throw new Error(
                `Técnica "${technique}" sem PRINCÍPIO.`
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
            difficulty: difficulty as Difficulty,
        };
    });
}

async function main(): Promise<void> {
    console.log(
        "=== TESTE DE INGESTÃO DE TÉCNICAS CRIATIVAS ===\n"
    );

    console.log(`Arquivo: ${FILE_PATH}`);

    const content =
        await readFile(FILE_PATH, "utf8");

    console.log(
        `Caracteres lidos: ${content.length}`
    );

    const techniques =
        parseTechniques(content);

    console.log(
        `Técnicas encontradas: ${techniques.length}\n`
    );

    if (techniques.length !== 15) {
        throw new Error(
            `Quantidade inesperada de técnicas: ${techniques.length}. Esperado: 15.`
        );
    }

    for (
        const [index, technique]
        of techniques.entries()
    ) {
        console.log(
            `${index + 1}. ${technique.technique}`
        );

        console.log(
            `   Categoria: ${technique.category}`
        );

        console.log(
            `   Dificuldade: ${technique.difficulty}`
        );

        console.log(
            `   Estrutura: ${technique.structure
                ? "OK"
                : "ausente"
            }`
        );

        console.log(
            `   Aplicações: ${technique.applications
                ? "OK"
                : "ausente"
            }`
        );

        console.log(
            `   Exemplo: ${technique.abstractExample
                ? "OK"
                : "ausente"
            }`
        );

        console.log();
    }

    const difficulties = techniques.reduce(
        (counts, technique) => {
            counts[technique.difficulty]++;
            return counts;
        },
        { 1: 0, 2: 0, 3: 0 }
    );

    console.log("=== RESUMO ===");

    console.log(
        `Total: ${techniques.length}`
    );

    console.log(
        `Dificuldade 1: ${difficulties[1]}`
    );

    console.log(
        `Dificuldade 2: ${difficulties[2]}`
    );

    console.log(
        `Dificuldade 3: ${difficulties[3]}`
    );

    console.log("\nTESTE APROVADO.");
}

main().catch((error) => {
    console.error("\nTESTE FALHOU.");

    console.error(
        error instanceof Error
            ? error.message
            : String(error)
    );

    process.exitCode = 1;
});