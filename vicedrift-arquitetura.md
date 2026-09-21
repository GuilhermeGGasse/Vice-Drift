flowchart TB
    subgraph FE["FRONTEND"]
        UI["Interface minimalista/preta<br/>Home · Projetos · Editor de roteiro"]
    end

    subgraph BE["BACKEND"]
        API["API REST + Auth"]
        DB[("Postgres<br/>projeto · pesquisa pessoal · ideia · roteiro · vínculos")]
        API --> DB
    end

    subgraph ORCH["ORCHESTRATE"]
        direction TB
        GIN["guardrails/input"]
        RAGQ["rag/ (retrieval)"]
        PROMPT["prompts/"]
        GEN["generation/"]
        GOUT["guardrails/output"]

        GIN --> RAGQ
        RAGQ --> PROMPT
        PROMPT --> GEN
        GEN --> GOUT
    end

    subgraph KB["BASE DE CONHECIMENTO"]
        VDB[("Vector DB<br/>chunks + embeddings<br/>status: verified / rumor / rejected")]
    end

    subgraph LEARN["APRENDIZADO PERIÓDICO"]
        direction TB
        COLLECT["Coleta automática<br/>(patch notes, newswire, etc.)"]
        BUFFER["Buffer de pendentes"]
        CURATE["Curadoria manual<br/>(aprova / rotula fato-rumor / rejeita)"]
        IDEASTOCK["Geração de estoque<br/>de ideias proativas<br/>(1-2/dia)"]

        COLLECT --> BUFFER --> CURATE
        CURATE --> IDEASTOCK
    end

    UI <--> |API REST| API
    API --> |delega tarefa de IA| ORCH
    ORCH --> |resultado gerado| API

    RAGQ <--> |consulta| VDB
    CURATE --> |conteúdo aprovado| VDB
    IDEASTOCK --> |ideias prontas| API

    style FE fill:#1a1a2e,color:#fff,stroke:#e94560
    style BE fill:#16213e,color:#fff,stroke:#0f3460
    style ORCH fill:#0f3460,color:#fff,stroke:#e94560
    style KB fill:#16213e,color:#fff,stroke:#0f3460
    style LEARN fill:#1a1a2e,color:#fff,stroke:#e94560
