# Fontes configuráveis — ViceDrift

## Arquitetura e limites

O cadastro `sources.ts` define aquisição e preparação. `feedUrl` ativa RSS; `firecrawl` ativa map/search/scrape; `crawl` ativa navegação HTTP controlada. Uma fonte pode ter RSS e Firecrawl. Firecrawl tem precedência sobre o crawler HTTP no mesmo ciclo. Uma fonte exclusivamente Firecrawl já não precisa declarar um crawler artificial.

O fluxo preservado é:

`configuração → discovery/URL/deduplicação/registry → aquisição → preparação → filtros → ingestArticle → normalização/tradução → chunking → evidenceType por chunk → embedding → PostgreSQL/pgvector`.

O RSS continua filtrando título/resumo ANTES de extrair a página. Firecrawl mantém o filtro de discovery antes do scrape e o filtro editorial/relevância após preparar o artigo. Crawling e URL manual usam os filtros após extração. A ordem real de chunking/classificação não foi alterada.

`sourceTier` vem da configuração; não garante verdade. `evidenceType` continua calculado por chunk no núcleo existente. `status` foi preservado. Firecrawl continua usando `publishedAtSource: "fallback"` e horário da preparação: isso NÃO é uma data de publicação verificada. Essa proveniência continua nos logs/preparação, não foi adicionada ao metadata dos embeddings.

## Exemplo de fonte nova

Exemplo fictício para o array `sources`, sem adicionar lógica ao pipeline:

```ts
{
  id: "nova-fonte",
  name: "Nova fonte",
  sourceTier: "medium", // decidir após avaliar a fonte
  language: "en-US",
  defaultStatus: "verified",
  // feedUrl: "https://news.example.test/feed.xml", // somente após validar o feed
  firecrawl: {
    mapUrl: "https://news.example.test",
    search: "Grand Theft Auto VI",
    limit: 5, // começar com amostra pequena
    sitemap: "include",
    includeSubdomains: false,
    allowedHosts: ["news.example.test"],
    allowedPathPrefixes: ["/articles/"],
    excludedPathPrefixes: ["/articles/ads/"],
    scrapeDelayMs: 3000,
  },
  extraction: {
    cleanerRules: [...DEFAULT_MARKDOWN_RULES, "advertisement-lines"],
    // Para RSS completo; ausente significa buscar a página HTML:
    // feedContent: "prefer",
    // Para RSS com fallback HTML ou crawler/manual:
    // contentSelector: "article p",
    // titleSelector: "h1",
  },
}
```

`DEFAULT_MARKDOWN_RULES` já está importado em `sources.ts`. Não há nova camada de capabilities. Não foi necessário migrar `feedUrl` para um bloco `rss`, evitando quebra de callers.

`allowedHosts` é exato, incluindo aliases www quando necessários. Se omitido em Firecrawl, somente o host de `mapUrl` é aceito. `includeSubdomains` controla o map remoto e NÃO amplia a autorização local: liste explicitamente os hosts desejados. Includes/excludes Firecrawl são prefixos literais de pathname, sem regex/glob; exclusão vence. Os padrões do crawler HTTP continuam usando `*` e `$`, como antes. Não confundir as duas sintaxes.

Os campos `extraction.hosts/includeSubdomains` servem apenas ao lookup dos callers antigos que extraem HTML passando só URL. Eles NÃO concedem autorização de crawling. Novos callers do pipeline passam a configuração explicitamente. O registro legado IGN foi preservado em configuração, sem ativar IGN como fonte.

## Limpeza reutilizável

`extraction.cleanerRules` é uma lista tipada e ordenada que substitui a lista padrão. Ausente mantém o comportamento genérico anterior. `[]` preserva o Markdown, exceto trim e normalização de linhas vazias. Regras inválidas falham explicitamente.

| Regra | Comportamento preservado |
|---|---|
| `skip-menu` | Remove `Skip the Menu` inicial. |
| `markdown-images` | Remove sintaxe/URL da imagem e preserva texto alternativo. |
| `video-ui` | Remove linha `Tap to unmute`. |
| `related-stories` | Corta do heading `Related Stories` até o fim. |
| `social-embeds` | Remove interface X/Twitter/YouTube; preserva texto de posts e títulos úteis. |
| `skip-content-link` | Remove linha de link `Skip to content`. |
| `advertisement-lines` | Remove linhas compostas apenas por `Advertisement`. |
| `author-footer` | Corta do heading `About the Authors` até o fim. |

As cinco primeiras são o padrão anterior. GameSpot adiciona as três últimas, na ordem anterior. Rockstar mantém o padrão anterior. Todas podem ser reutilizadas sem testar o ID da fonte. As regras são para Markdown Firecrawl: não são aplicadas artificialmente a HTML/RSS. Seletores HTML continuam em configuração.

Os cortes por heading são potencialmente destrutivos: valide amostras em que existam seções factuais após esses headings. A regex histórica de subscribers em embeds também pode remover uma linha editorial semelhante. Essas heurísticas foram preservadas, não ampliadas. Texto factual, alt text e posts são cobertos por regressões sintéticas; isso não substitui amostras reais do novo site.

## Onboarding e preview

1. Adicione uma entrada, começando com limite pequeno e hosts/caminhos restritos.
2. Rode `npm run audit:discovery -- --source nova-fonte --preview`.
3. Confira URLs nos eventos de discovery, decisões e `article_preview` dos artigos aceitos.
4. Compare `markdown_cleaned`: tamanho antes/depois e regras que modificaram o texto. Confira trechos factuais completos, embeds, imagens, anúncios e rodapés.
5. Ajuste configuração e repita o dry-run. Não relaxe filtros apenas para aumentar volume.
6. Rode testes de ingestão e dry-run completo antes de escolher uma execução com escrita.

```sh
npm run test:ingestion
npm run typecheck
npm run audit:discovery -- --source rockstar --preview
npm run audit:discovery -- --source gamespot --preview
```

`--preview` só é aceito sem `--write`, mostra o conteúdo preparado completo em logs e não persiste no banco. Não há um novo comando discovery-only: o dry-run existente inclui descoberta e preparação. Use limites pequenos para inspeção inicial. O preview aparece após os filtros: artigos rejeitados continuam tendo decisões/tamanhos nos logs, mas não são apresentados como aceitos.

Dry-run não consulta registry, não reserva cooldown e não gera embeddings/tradução. Firecrawl map/scrape pode consumir créditos; o classificador de discovery pode chamar OpenAI em casos ambíguos. A configuração global atual ainda exige OPENAI_API_KEY, DATABASE_URL e JWT_SECRET ao importar a etapa Firecrawl, além de FIRECRAWL_API_KEY para executá-la. Nenhuma credencial vem neste ZIP. O RSS-only `npm run audit:rss` não precisa delas. Não confundir dry-run com operação totalmente offline ou sem custos externos.

A importação Firecrawl no runner agora é adiada até uma fonte precisar dela; fontes só RSS/crawl não ficam bloqueadas por essa integração.

## Identidade e proteções

A normalização existente continua removendo fragmento e uma barra final não raiz, preservando query e ordem, protocolo e caixa do caminho. Nenhuma migração ou reescrita de URLs existentes foi executada.

Firecrawl consulta URL original, normalizada e variante com barra final antes de pagar por scrape. A coordenação comum consulta esses aliases no registry e na verificação de embeddings. Um alias legado/parcial bloqueia mesmo se outro alias estiver completo. `processed`, `rejected` e `failed` no limite continuam bloqueando; falha abaixo do limite continua elegível.

Os hosts/caminhos retornados pelo map são verificados antes do scrape e a URL retornada no metadata é verificada antes da preparação. URLs finais também entram em `seenUrls`. O limite configurado é aplicado localmente mesmo se o map devolver mais links. O delay é respeitado entre tentativas, inclusive após falha.

Os redirects feitos internamente pelo provedor NÃO são interceptados pela aplicação: a validação do metadata final ocorre depois da aquisição remota. Não há promessa de controle local de cada salto do Firecrawl. O crawler HTTP próprio mantém seu controle anterior de robots/hosts/redirects. Não há browser automation, fila distribuída ou scheduler novo.

Tracking diferente, HTTP versus HTTPS, aliases de hosts e republicações não são deduplicação semântica. Falhas ocorridas na aquisição Firecrawl antes de produzir candidato ainda são contabilizadas no lote, sem uma nova máquina de retry persistente; esse comportamento anterior não foi redesenhado.

## Logs para acompanhar

- `rss_source_summary` e `article_decision`: cobertura e razões de rejeição, sem alterar filtros.
- `firecrawl_discovery_decision`: etapa determinística/LLM e razão antes do scrape.
- `firecrawl_discovery_skipped`: host/path/registry.
- `firecrawl_source_summary`: mapped, considered, candidates, failed, duplicates, rejected, skipped.
- `markdown_cleaned`: originalChars, contentChars e mudanças por regra.
- `article_prepared`: source, via, tamanho, entrada do filtro e publishedAtSource.
- `article_preview`: artigo preparado, apenas se solicitado em dry-run.
- `discovery_summary`: separa `discoveryRejected` das rejeições editoriais de artigo.
- `article_embeddings_committed`: sourceTier, chunkCount e evidenceCounts na escrita.

Tamanho muito reduzido após uma regra pede inspeção; não há novo threshold automático. Baixa aceitação pode refletir pouco material factual e não é motivo automático para relaxar o domínio GTA 6.
