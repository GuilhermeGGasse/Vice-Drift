import { normalizeText } from "../services/ingestion/normalize-text.js";

const samples = [
  {
    name: "Espaços duplicados",
    input: "GTA 6    will   have   new mechanics.",
  },
  {
    name: "Espaços antes de pontuação",
    input: "Vice City is huge . It is detailed , alive and reactive !",
  },
  {
    name: "Quebras excessivas",
    input: "First paragraph.\n\n\n\nSecond paragraph.",
  },
  {
    name: "Tabs e espaços ao redor de quebra",
    input: "First line.   \n   Second line.\t\tThird part.",
  },
  {
    name: "Caracteres invisíveis",
    input: "Grand\u200B Theft\uFEFF Auto VI",
  },
  {
    name: "Palavras coladas devem permanecer",
    input: "This camefromthe original article and Instead ofshooting directly.",
  },
];

for (const sample of samples) {
  const normalized = normalizeText(sample.input);

  console.log("\n================================");
  console.log(sample.name);

  console.log("\nANTES:");
  console.log(JSON.stringify(sample.input));

  console.log("\nDEPOIS:");
  console.log(JSON.stringify(normalized));

  console.log("\nCODE POINTS:");
  console.log(
    Array.from(normalized).map((char) => ({
      char,
      code: `U+${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`,
    }))
  );
}