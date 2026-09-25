# Discovery híbrido — ViceDrift

## O que foi implementado

RSS, crawling controlado e entrada manual por URL convergem para `article-pipeline.ts`, que coordena registry, preparação, filtros e chamada ao `ingestArticle` existente. A implementação de `ingestArticle`, classificação epistemológica, chunking, embedding e persistência permaneceu intacta.

O RSS continua funcionando pelos comandos anteriores. O scheduler RSS existente não foi alterado, e nenhum scheduler híbrido foi criado. Nenhuma fonte de crawling foi ativada automaticamente; a configuração entregue mantém somente a GameSpot com RSS. Os artigos do `sources.zip` anterior não foram adicionados como feeds.

## Compatibilidade dos filtros

Antes da centralização, foi criado e executado `rss-regression.test.ts` contra o código anterior. O snapshot registra decisões, scores, razões, summaries e artigos aceitos para 14 casos, incluindo português, fallback HTML, summary vazio, menções apenas no resumo e casos ambíguos.

Depois, a política foi movida para `evaluateArticle`. O snapshot passou sem ser atualizado. Os arquivos `relevance.ts` e `editorial-value.ts` não foram modificados.

O RSS conserva sua pré-filtragem por título/resumo para não baixar artigos que já seriam rejeitados. O resumo mantém exatamente a precedência antiga: `contentSnippet.trim() || content.trim() || ""`. Não é substituído pelo texto integral. O novo runner e o adaptador RSS legado usam a mesma função de decisão.

Para crawling/manual, primeiro é extraído o artigo; o filtro recebe o título e a meta description, com fallback para o primeiro parágrafo, limitado a 1.000 caracteres. Essa regra só se aplica às entradas novas. Os termos/pesos permanecem iguais, inclusive a limitação conhecida de vocabulário editorial predominantemente inglês antes da tradução.

## Arquivos principais

| Arquivo | Responsabilidade |
|---|---|
| `sources.ts` | Cadastro único, RSS, crawling opcional e seletores. `rssSources` continua disponível como visão compatível. |
| `rss.ts` | Adaptador legado e descoberta RSS sem persistência para o runner híbrido. |
| `crawl.ts` | Navegação limitada, descoberta de artigos, registry antes do download e logs. |
| `crawl-http.ts` | Host, robots, redirects, intervalos, timeout e orçamento de requisições. |
| `robots.ts` | Regras de acesso do ViceDriftBot; nenhum sitemap é seguido. |
| `url-policy.ts` | Identidade conservadora de URL e separação de caminhos. |
| `discovery-state.ts` | Uma reserva atômica de intervalo por fonte. |
| `prepare-article.ts` / `rss-article.ts` | Preparação de HTML e compatibilidade RSS. |
| `article-filter.ts` | Política única de decisão, sem alteração dos filtros. |
| `article-pipeline.ts` | Tentativas, preparação, decisão, deduplicação persistente e chamada ao núcleo. |
| `discovery-ingestion.ts` | RSS primeiro, crawling explicitamente configurado depois; entrada manual por URL. |

O importador JSON `scripts/ingest.ts` foi preservado e passou a resolver tiers no cadastro completo de fontes. Ele continua recebendo artigos já preparados; não foi convertido em crawling.

## Configurar uma fonte

`feedUrl` continua aceito no formato anterior. Acrescente `crawl` e `extraction` para uma fonte híbrida; omita `feedUrl` para uma fonte exclusivamente crawl. A presença de `crawl` é uma escolha explícita: um feed pequeno ou com baixa aceitação não ativa crawling por conta própria.

Exemplo ilustrativo para adicionar ao array `sources` após validar a fonte e seus seletores — o domínio de exemplo não é uma fonte real:

```ts
{
  id: "fonte-exemplo",
  name: "Fonte exemplo",
  sourceTier: "medium",
  language: "en-US",
  defaultStatus: "verified",
  // feedUrl: "https://news.example.test/feed.xml", // se existir um feed validado
  extraction: {
    titleSelector: "h1",
    contentSelector: "article p",
  },
  crawl: {
    startUrls: ["https://news.example.test/gta6"],
    allowedHosts: ["news.example.test"],
    navigationPaths: ["/gta6$", "/gta6/page/*"],
    articlePaths: ["/articles/*"],
    excludePaths: ["/articles/ads/*"],
    maxDepth: 2,
    maxPages: 20,
    maxQueueSize: 100,
    concurrency: 2,
    delayMs: 1000,
    maxDurationMs: 60000,
    cooldownMs: 3600000,
  },
}
```

Regras importantes:

- Hosts são exatos; `www` e outros subdomínios precisam ser listados explicitamente. O cadastro é controlado pelo mantenedor, não por conteúdo remoto.
- Padrões começam no início do caminho. `*` representa qualquer sequência; `$` exige final exato. Sem `$`, a regra funciona como prefixo. Query strings não fazem parte da seleção de caminhos.
- Exclusões têm prioridade. Em sobreposição, **navegação ganha de artigo**: páginas de navegação nunca viram candidatas à ingestão nem registros de artigo.
- Artigos são folhas: seus links de matérias relacionadas não são explorados.
- As seeds têm profundidade zero. A fila total e as requisições de páginas, incluindo redirects, têm limites. Concorrência configurável de 1 a 4.
- Timeout por requisição: 10 segundos; HTML até 2 MB; robots até 512 KB; até cinco redirects. A janela total de discovery também é limitada.
- Um extrator ausente/inválido não ativa fallback para o corpo inteiro da página.

## Robots e restrições

Cada origem tem seu `robots.txt` consultado antes das páginas. Há uma única leitura por origem durante a execução, sem cache persistente. O agente é `ViceDriftBot`.

O parser considera grupos de user-agent, Allow/Disallow, caminho mais específico, empate favorável a Allow, curingas, final de caminho e percent-encoding. Também respeita `Crawl-delay`. Referência técnica: [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309.html).

Ausência via HTTP 404/410 permite prosseguir. Erros de rede, 401/403/429, 5xx ou robots devolvido como HTML bloqueiam acesso às páginas. A política é conservadora; não há contorno de login, bloqueios ou desafios. Redirect de robots para outra origem é recusado. Redirects de páginas só são seguidos se o destino passar novamente por host, caminhos e robots; hosts alternativos precisam pertencer à lista explícita da fonte.

Endereços IP literais, localhost, nomes locais e portas não padrão são recusados. A allowlist é de hosts configurados e não constitui proteção completa contra DNS rebinding de um domínio comprometido; não há uma API pública para cadastrar domínios arbitrários. Não foi introduzida automação de navegador.

## Estado persistente mínimo

Antes de habilitar execução real de crawling, aplique no banco alvo:

`services/ingestion/migrations/001-discovery-state.sql`

A tabela `ingestion_discovery_state` contém apenas `source_id`, `last_started_at` e `next_allowed_at`. A reserva usa um único INSERT/UPDATE condicional. O intervalo reservado é pelo menos a duração máxima do crawl mais 10 segundos, mesmo se o cooldown configurado for menor. Falhas não provocam um ciclo de repetição imediata.

Essa migração não foi executada durante o desenvolvimento. O RSS legado e a auditoria sem gravação não dependem dessa tabela. Se ela estiver ausente numa execução real de crawl, essa fonte falha explicitamente; o sistema não ignora a proteção.

O registry de artigos continua preservando estados terminais e o limite de tentativas. Páginas de navegação são revisitadas após o intervalo para descobrir links novos. Não há persistência da fila, histórico de HTML, cache de páginas ou scheduler novo.

URLs são normalizadas por sintaxe e remoção de fragmento, mantendo protocolo, caixa do caminho, barra final e todos os parâmetros/ordem da query. Não há remoção indiscriminada de parâmetros, confiança automática em canonical ou reescrita do registry antigo. Chaves exatas disponíveis são consultadas junto à URL normalizada. Variantes de tracking e republicações entre veículos não são deduplicação semântica; permanecem uma limitação explícita.

## Execução

Na pasta backend:

```sh
npm run test:ingestion
npm run audit:discovery
npm run audit:discovery -- --source gamespot
```

A auditoria faz requisições de discovery/preparação, mas não carrega credenciais, consulta o registry, reserva intervalos, chama IA ou grava embeddings. Portanto, seus candidatos não equivalem ao número de artigos novos no banco. Os limites por execução, regras de host e robots continuam valendo.

Execução real, após configurar e auditar as fontes e aplicar a migração quando houver crawl:

```sh
npm run ingest:discovery
```

URL manual, usando uma fonte com política de host/caminho e extrator configurados:

```sh
npm run audit:discovery -- --source fonte-exemplo --url https://news.example.test/articles/exemplo
npm run ingest:discovery -- --source fonte-exemplo --url https://news.example.test/articles/exemplo
```

A entrada manual busca somente o artigo e seus redirects, sem expandir links ou reservar o intervalo da fonte. Continua respeitando robots, filtros e registry; falhas HTTP reais contam como tentativas. Uma URL de navegação não é aceita nesse modo.

Use um processo de ingestão por vez no MVP. O estado mínimo protege o discovery por fonte e a persistência existente protege a gravação por URL, mas não é um mecanismo distribuído de reserva de todas as chamadas à IA.

## Datas e epistemologia

`publishedAtSource` foi adicionado ao artigo preparado e aos logs: `feed`, `page` ou `fallback`. Na ausência de data válida extraída de uma página, o fallback permanece a data atual, explicitamente identificado. O caminho RSS conserva seu comportamento de data anterior.

**Esse campo não é persistido nos embeddings nesta etapa:** o núcleo `ingestArticle` foi mantido byte a byte intacto e continua serializando seus campos explícitos. `sourceTier`, `evidenceType` e `status` já persistidos permanecem inalterados. Tier vem da configuração, nunca de uma afirmação do HTML.

## Observabilidade

- `rss_discovered`: itens recebidos e candidatos estruturais RSS.
- `crawl_deferred`: intervalo persistente ainda ativo.
- `crawl_summary`: fila, navegação, candidatos, conhecidos, duplicados, excluídos, bloqueios, falhas e limites.
- `crawl_blocked` / `crawl_failed`: motivo e URL; bloqueio por política não é aceitação nem prova de ausência de conteúdo.
- `article_prepared`: método, tamanho, origem de data e tipo de resumo usado.
- `article_decision`: decisão, scores e razões comuns.
- `article_skipped`: registry impediu repetir o trabalho.
- `article_embeddings_committed`: log existente do núcleo, apenas após persistência completa.
- `discovery_summary`: totais da execução; o CLI termina com erro quando há falhas de discovery ou processamento.

O adaptador RSS legado mantém seu diagnóstico `rss_source_summary`. Uma fonte RSS com falha não impede um crawl explicitamente configurado, mas a falha permanece nos totais. Uma fonte sem crawler nunca passa a usar um automaticamente.

## Validação desta entrega

- 164 testes passaram, em 13 arquivos, incluindo os testes anteriores, o snapshot RSS e testes integrados de discovery até o `ingestArticle` real.
- Cobertura de robots, host, redirects, loops, normalização, limites de profundidade/fila/páginas/concorrência, cooldown, registry, deduplicação RSS+crawl, manual, filtros, origem de data e propagação epistemológica.
- TypeScript e emissão do recorte de ingestão, seus testes e callers passaram.
- Seis scripts existentes de ingestão/filtros passaram: chunking, normalização, relevância, editorial, validação de artigos e filtros RSS.
- Typecheck global apresenta exatamente os mesmos nove erros da baseline, nos quatro scripts antigos já conhecidos. A tentativa de build global também continua bloqueada por esses erros. Nenhum deles foi corrigido fora do escopo.
- Hashes confirmaram `ingest-article.ts`, `epistemic-classification.ts`, `relevance.ts` e `editorial-value.ts` intactos. Retrieval, prompts, geração, grounding, autenticação, domains e persistência de embeddings não foram alterados.

HTTP, registry, estado persistente e APIs externas foram simulados nos testes integrados. Não houve crawling de fontes reais, chamada à OpenAI, ingestão no banco ou aplicação da migração nesta implementação. A validação real de cada nova fonte e do banco alvo continua sendo necessária antes de ampliar o corpus.
