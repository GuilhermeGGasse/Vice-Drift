# Discovery híbrido — ViceDrift

Guia atual de fontes, limpeza, operação e limitações: [SOURCE-CONFIGURATION.md](./SOURCE-CONFIGURATION.md).

RSS, Firecrawl, crawler HTTP controlado e URL manual convergem para `article-pipeline.ts` e o mesmo `ingestArticle`. O importador JSON permanece em `scripts/ingest.ts`. RSS executa primeiro; fontes com Firecrawl não executam também o crawler HTTP no mesmo ciclo. Atualmente GameSpot usa RSS + Firecrawl, e Rockstar tem Firecrawl e configuração HTTP de fallback explícito. Não há fallback automático após falha Firecrawl.

## Crawler HTTP e URL manual

Configure `crawl` com startUrls, allowedHosts, navigationPaths, articlePaths, excludePaths, maxDepth, maxPages, maxQueueSize, concurrency, delayMs, maxDurationMs e cooldownMs; configure `extraction.contentSelector` e, se necessário, titleSelector.

Hosts são exatos. Padrões de caminho são ancorados no início; `*` aceita qualquer sequência e `$` exige final. Exclusões vencem; navegação vence em sobreposição com artigos. Páginas de navegação nunca são candidatas à ingestão. Artigos são folhas e não expandem links relacionados.

Seeds têm profundidade zero. Concorrência HTTP de 1 a 4, timeout por requisição de 10 segundos, HTML até 2 MB, robots até 512 KB e até cinco redirects. Orçamento e janela total são limitados. `robots.txt` é consultado por origem antes de páginas; 404/410 permite ausência, demais erros bloqueiam. User-agent: ViceDriftBot. Hosts/caminhos/robots são revalidados em redirects HTTP. Sem browser automation. Isso descreve o crawler próprio, não as requisições internas do Firecrawl.

O estado persistente continua mínimo: `ingestion_discovery_state`, criado pela migração `migrations/001-discovery-state.sql`. Aplique-a no banco alvo antes de usar escrita no crawler HTTP. Há apenas reserva atômica de intervalo por fonte, sem scheduler, fila persistente ou cache de páginas. Nenhuma migração foi aplicada nesta entrega.

```sh
npm run audit:discovery -- --source id-da-fonte --preview
npm run audit:discovery -- --source id-da-fonte --url https://host-permitido/caminho-de-artigo --preview
```

A URL manual ainda usa o cliente HTTP controlado e exige `crawl` + seletor HTML, mesmo se a fonte também tiver Firecrawl. Ela não inicia navegação nem altera cooldown da fonte. `--preview` exige dry-run. A execução com escrita permanece disponível via `npm run ingest:discovery`, somente após configuração e validação pelo mantenedor.

O RSS legado e seu scheduler foram preservados. O pré-filtro RSS continua usando título/summary original; não é substituído pelo corpo. Os filtros de relevância/editorial e o núcleo de chunking/classificação/embedding/persistência permanecem sem alteração nesta refatoração.

Dry-run evita escrita/consulta de registry e embeddings, mas pode usar serviços pagos no caminho Firecrawl. Consulte o guia atual para credenciais, custos de aquisição, previews, aliases de URL e limitações conhecidas.
