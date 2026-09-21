import { chunkText } from '../services/ingestion/chunking.js';

const texto = `cole aqui o texto de um artigo real, com quebras de parágrafo (\n\n) preservadas`;

const chunks = chunkText(texto);

console.log(`Total de chunks: ${chunks.length}\n`);

chunks.forEach(c => {
  console.log(`--- Chunk ${c.index} ---`);
  console.log(c.text);
  console.log(`(${c.text.length} caracteres)\n`);
});