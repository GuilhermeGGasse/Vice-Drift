/** Shared preparation limits. Keep RSS values unchanged. */
export function validateArticleContent(content: string, url: string): void {
  if (!content.trim()) throw new Error(`Conteúdo vazio extraído do artigo: ${url}`);
  if (content.length < 300) throw new Error(`Conteúdo muito curto (${content.length} caracteres): ${url}`);
  if (content.length > 100_000) throw new Error(`Conteúdo excessivamente grande (${content.length} caracteres): ${url}`);
}
