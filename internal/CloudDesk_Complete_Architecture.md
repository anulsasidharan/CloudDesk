# CloudDesk: Complete Architecture

*Autonomous Customer Support & Resolution Platform*

Synthesised from `internal/` (design_evolution, Infra_design_evolution, explain_codebase, QnA, AWS runbook), `CLAUDE.md`, and the Terraform files now in `deployment/aws/`. All diagrams are Mermaid.

**Honest status (CLAUDE.md §15.1):** everything below is *implemented and validated locally*. The AWS Terraform has grown beyond the scaffold the runbook describes (VPC, ALB, ECS services, EFS, Redis, IAM now exist as `.tf` files on `feat/aws_deployment`), but **nothing has been applied to a real AWS account** and the CI workflows have not run on GitHub. Dashed lines mean *planned / reserved / not wired*.

---

## 1. System context

Who uses it and what it talks to.

```mermaid
flowchart LR
    AG(["Support agent<br/>(agent role)"])
    VW(["Viewer<br/>(read-only)"])
    AD(["Admin<br/>(roles, reindex)"])

    subgraph CD["CloudDesk platform"]
        FE["Next.js 15 console"]
        BE["FastAPI + LangGraph backend"]
    end

    SB["Supabase<br/>Auth + Postgres"]
    LLM["LLM provider<br/>fake (demo) / OpenAI"]
    LS["LangSmith<br/>(optional tracing)"]
    QD["Qdrant<br/>(reserved)"]
    MOCK["Mock integrations<br/>email, billing, workspace"]
    MCP["MCP clients<br/>(read-only tools)"]

    AG & VW & AD -->|HTTPS| FE
    FE -->|"REST /api/v1 + Bearer JWT"| BE
    FE -.->|"sign-in, anon key"| SB
    BE -->|"JWKS / JWT verify, SQL"| SB
    BE --> LLM
    BE -.-> LS
    BE -.-> QD
    BE --> MOCK
    MCP --> BE
```

Non-goals for v1: real emails or refunds, multi-language, customer-facing widget.

---

## 2. Logical architecture (three tiers + AI core)

```mermaid
flowchart TB
    subgraph T1["Tier 1: Presentation (frontend/)"]
        direction LR
        PG["App Router pages<br/>/login /signup /dashboard /tickets /tickets/[id]<br/>/customers /knowledge /escalations /agents /audit /settings"]
        UI["components/ui kit<br/>+ layout/nav.ts"]
        LIB["lib/api.ts (only door to backend)<br/>types.ts · hooks.ts (usePolling 2s) · AuthProvider"]
        PG --> UI
        PG --> LIB
    end

    subgraph T2["Tier 2: Application (backend/app/)"]
        direction TB
        MW["Middleware (outer to inner)<br/>CORS → RequestId → RateLimit → Audit"]
        API["API layer: routers under /api/v1<br/>auth · users · dashboard · tickets · approvals<br/>customers · knowledge · escalations · agents · audit"]
        SEC["core/security.py<br/>JWT (HS256 / ES256 via JWKS) · require_role<br/>viewer 1 < agent 2 < admin 3"]
        SVC["Services<br/>workflow_service · approval_service · seed_service"]
        REPO["Repositories (all SQL, SQLAlchemy 2 async)"]
        CORE["core/: config · llm factory · guardrails<br/>logging · redis · observability · database"]
        TOOLS["tools/: ToolRegistry + ToolPolicy<br/>@tool functions"]
        MW --> API --> SEC
        API --> SVC --> REPO
        SVC --> AGENTS
        API --> CORE
    end

    subgraph AI["AI core (top-level packages)"]
        direction TB
        AGENTS["agents/: LangGraph graph, state, nodes,<br/>6 specialists, rules, prompts, checkpointer"]
        RAG["rag/: chunking · vector_store · retriever · ingest"]
        MEM["memory/: short_term (Redis) · long_term (DB) · memory_service"]
        INT["integrations/: protocols · mock adapters · MCP server"]
        AGENTS --> RAG
        AGENTS --> MEM
        AGENTS --> TOOLS
        TOOLS --> INT
    end

    subgraph T3["Tier 3: Data stores"]
        direction LR
        DB[("SQLite (demo)<br/>Postgres / Supabase (cloud)")]
        CP[("Checkpoint DB<br/>checkpoints.db / :memory:")]
        RD[("Redis / fakeredis")]
        VS[("In-memory vector store<br/>Qdrant (reserved)")]
    end

    LIB -->|"HTTPS, Bearer JWT, X-Request-ID"| MW
    REPO --> DB
    AGENTS --> CP
    MEM --> RD
    MW -.->|"rate limit counters"| RD
    RAG --> VS
    MEM --> DB
```

### Layering rules (enforced by review and tests)

| Layer | May | Must not |
|---|---|---|
| API | HTTP, validation, auth, RBAC, background tasks | hold business rules |
| Services | orchestrate repos + graph | talk HTTP |
| Repositories | all SQL | call LLMs |
| Core | config, llm, security, logging | import `agents/` |
| Tools | `@tool` + policy + registry | be bypassed |
| Agents | state, graph, nodes, specialists | write SQL directly |
| RAG | chunk, index, retrieve | know about tickets |
| Memory | short and long-term facades | store secrets |
| Integrations | protocols + mocks + MCP | be imported by `core` |
| Frontend | pages, typed client | hold the service-role key |

---

## 3. The ticket pipeline (LangGraph workflow)

`Understand → Classify → Investigate → Retrieve → Troubleshoot → Decide → Resolve → Act → Escalate → Remember`

```mermaid
flowchart TD
    S([START]) --> N1["understand_ticket<br/>Supervisor: category + summary<br/>rule_category + scan_for_injection"]
    N1 --> N2["classify_severity<br/>Supervisor: low..critical<br/>rules can raise, never lower"]
    N2 --> N3["customer_context<br/>Customer Agent (no LLM)<br/>customer, subscription, history, memory notes"]
    N3 --> N4["knowledge_retrieval<br/>Knowledge Agent: hybrid RAG<br/>evidence + similar cases"]
    N4 --> N5["troubleshooting<br/>Troubleshooting Agent<br/>causes + numbered steps, check_service_status"]
    N5 --> N6["resolution_planning<br/>Resolution Agent<br/>deterministic plan_actions + grounded reply<br/>validate_customer_output"]
    N6 --> N7{"risk_check<br/>assess_risk()"}

    N7 -->|"policy escalation matched"| ESC["escalation<br/>Escalation Agent<br/>rules always win, create_escalation"]
    N7 -->|"approval-required action pending"| HA["human_approval<br/>interrupt() pauses graph"]
    N7 -->|"low risk"| EX["execute_resolution<br/>ToolRegistry.execute"]

    HA -->|approved| EX
    HA -->|rejected| ESC
    EX --> TS["ticket_summary"]
    ESC --> TS
    TS --> MU["memory_update<br/>record_resolution, scrub()"]
    MU --> E([END])

    classDef gate fill:#fff3cd,stroke:#b58900,color:#333
    classDef policy fill:#fde2e2,stroke:#c33,color:#600
    class HA,N7 gate
    class ESC policy
```

**Risk = high when:** plan has approval-required actions, a policy escalation fired, severity is critical, injection was detected, or output validation failed.

### The six specialist agents

| Agent | Nodes | Output schema | Tools | Deterministic rules layer |
|---|---|---|---|---|
| Support Supervisor | understand, classify, ticket_summary | `Classification`, `SeverityAssessment` | none | `rule_category`, `rule_severity`, `scan_for_injection` |
| Customer | customer_context | `CustomerContext` | get_customer, get_subscription, get_ticket_history | none (no LLM) |
| Knowledge | knowledge_retrieval | `Evidence[]`, `PreviousCase[]` | search_docs | Jaccard overlap |
| Troubleshooting | troubleshooting | `Diagnosis` | check_service_status | playbook per category |
| Resolution | resolution_planning | `ResolutionPlan` | plans update_ticket, create_refund_request, reset_demo_setting | `plan_actions`, `_ground_response`, `validate_customer_output` |
| Escalation | risk_check, escalation | `EscalationDecision` | create_escalation | `ESCALATION_RULES` always win |

### Rules-plus-LLM pattern (non-negotiable)

```mermaid
flowchart LR
    T["Ticket text<br/>(untrusted)"] --> W["wrap_untrusted<br/>+ SECURITY_PREAMBLE"]
    T --> R["Rules (deterministic)<br/>dispute, deletion, security,<br/>data loss, legal, enterprise outage"]
    W --> L["call_structured(LLM)<br/>judgement in grey areas"]
    R --> D{"Policy matched?"}
    L --> D
    D -->|yes| P["Policy decision wins"]
    D -->|no| J["Model decision<br/>vague escalations distrusted"]
    P & J --> V["validate_customer_output<br/>(no internal URLs, secrets, other customers)"]
```

---

## 4. Request flow: "Run AI workflow" and approval

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser (agent)
    participant A as FastAPI (/tickets, /approvals)
    participant WS as workflow_service
    participant G as LangGraph (background task)
    participant CP as Checkpointer
    participant DB as Database
    participant TR as ToolRegistry

    B->>A: POST /tickets/{id}/run (Bearer)
    A->>A: require_role(agent)
    A->>WS: create_run()
    WS->>DB: workflow_runs (running)
    A-->>B: 202 {workflow_id}
    A->>G: BackgroundTasks start_workflow
    loop every node
        G->>DB: save WorkflowState + workflow_events
    end
    loop every 2 s while running
        B->>A: GET /tickets/{id}/workflow
        A->>DB: read latest state
        A-->>B: completed_nodes, current_node
    end
    G->>CP: interrupt() at human_approval (thread_id)
    G->>DB: approval_requests, ticket = waiting_on_approval
    B->>A: POST /approvals/{id}/approve
    A->>A: require_role(agent), status must be pending else 409
    A->>G: resume Command(resume=approved)
    G->>CP: load state by thread_id
    G->>TR: execute(create_refund_request, approved=True)
    G->>DB: execute_resolution, ticket_summary, memory_update
    A-->>B: 200 {approval, workflow}
    B->>A: POST /tickets/{id}/reply
    A->>DB: audit row, message stored
```

---

## 5. RAG pipeline

```mermaid
flowchart LR
    subgraph Ingest["Ingest (make ingest / POST /knowledge/reindex, admin)"]
        KB["sample_data/knowledge_base/*.md<br/>15 articles, YAML front-matter"] --> CH["chunk_article<br/>heading split, 900 char windows, 150 overlap<br/>prefix: title - heading"]
        CH --> EMB["Embeddings<br/>FakeEmbeddings (hashed BoW, 384 dim)<br/>openai: not wired"]
        EMB --> VS[("VectorStoreService<br/>InMemory | Qdrant")]
        CH --> BM[("BM25 index")]
    end

    subgraph Query["Retrieve (retriever.py)"]
        Q["Query + category"] --> CACHE{"Redis cache<br/>rag:mode:category:top_k:query<br/>TTL 300 s"}
        CACHE -->|miss| SEM["Semantic search"]
        CACHE -->|miss| KW["Keyword (rank_bm25)"]
        SEM & KW --> RRF["Reciprocal rank fusion (k=60)"]
        RRF --> RR["Heuristic rerank<br/>category match + title overlap"]
        RR --> LR["Optional LLM rerank"]
        LR --> DD["One hit per article"]
        DD --> EV["Evidence<br/>{id, title, source kb://slug#section,<br/>snippet, score, url, article_id}"]
    end

    VS --> SEM
    BM --> KW
```

Modes: `hybrid` (default), `semantic`, `keyword`. Knowledge articles are the only source for customer-facing policy claims.

---

## 6. Tools, policy and approval gates

```mermaid
flowchart LR
    AGT["Agent / node"] -->|"execute(name, args, approved)"| REG["ToolRegistry"]
    REG --> POL{"ToolPolicy"}
    POL -->|"read-only or safe"| RUN["Run with TOOL_TIMEOUT_SECONDS"]
    POL -->|"requires approval and approved=False"| BLOCK["Blocked: needs human_approval"]
    POL -->|"unknown tool"| BLOCK
    RUN -->|ok| RES["ToolResult(ok=True)"]
    RUN -->|exception / timeout| FAIL["ToolResult(ok=False)<br/>never crashes graph"]
    RUN --> INT["integrations/ mock adapters"]
    RUN --> EVT["workflow_events: tool_called"]
```

| Tool | Writes | Approval |
|---|---|---|
| get_customer, get_subscription, get_ticket_history | no | no |
| search_docs, check_service_status | no | no |
| update_ticket | tickets | no |
| create_escalation | escalations | no (safe path) |
| reset_demo_setting | workspace admin | **yes** |
| create_refund_request | billing | **yes** (`MAX_REFUND_WITHOUT_APPROVAL=0`) |

---

## 7. Memory

```mermaid
flowchart TB
    subgraph ST["Short-term (Redis / fakeredis), TTL 24 h"]
        S1["Conversation per ticket"]
        S2["Workflow state"]
        S3["Retrieval cache (300 s)"]
    end
    subgraph LT["Long-term (customer_memory table), permanent"]
        L1["preference"]
        L2["past_issue"]
        L3["troubleshooting"]
        L4["note"]
    end
    CC["customer_context node"] -->|"recall_customer (up to 10)"| LT
    MU["memory_update node"] -->|"record_resolution + scrub()"| LT
    MU -.->|"never store: cards, keys, passwords,<br/>raw ticket bodies, other customers"| X["blocked by SECRET_PATTERNS"]
```

---

## 8. Data model

```mermaid
erDiagram
    profiles ||--o{ audit_logs : "actor"
    customers ||--o{ subscriptions : has
    customers ||--o{ workspaces : owns
    customers ||--o{ tickets : raises
    customers ||--o{ customer_memory : remembered
    tickets ||--o{ ticket_messages : contains
    tickets ||--o{ workflow_runs : "run history"
    workflow_runs ||--o{ workflow_events : traces
    workflow_runs ||--o{ approval_requests : pauses
    workflow_runs ||--o{ resolution_actions : plans
    tickets ||--o{ escalations : "escalated to team"
    products ||--o{ support_articles : documents
    incidents }o--o{ tickets : "affects"

    profiles { string id PK  string email  string role "viewer|agent|admin" }
    tickets { string id PK  string status  string category  string severity  string channel }
    workflow_runs { string id PK  json state "WorkflowState"  string status }
    approval_requests { string id PK  string status "pending|approved|rejected" }
    customer_memory { string id PK  string kind  text content }
    audit_logs { string id PK  string request_id  string method  string path }
```

Two forms on purpose: portable SQLAlchemy models (`String(36)` UUIDs, JSON not JSONB; SQLite and Postgres) and Postgres DDL (`database/schema.sql`, `rls_policies.sql`, `seed.sql`). 16 tables total; RLS on all data tables; backend uses the service-role key server-side only.

---

## 9. Security and trust boundaries

```mermaid
flowchart TB
    subgraph Browser["Untrusted: browser"]
        U["User"]
        ANON["Anon / publishable key only"]
    end
    subgraph Edge["Request guards (middleware order)"]
        C1["CORS"] --> C2["RequestId (N3)"] --> C3["RateLimit (N2)<br/>Redis fixed window, 120/min demo"] --> C4["Audit (N6)<br/>every non-GET"]
    end
    subgraph Auth["Identity"]
        J1["Supabase JWT<br/>HS256 legacy secret or ES256/RS256 via JWKS<br/>issuer required when SUPABASE_URL set"]
        J2["Demo JWT HS256, 8 h<br/>(no issuer: do not mix with SUPABASE_URL)"]
        RB["Role read from profiles.role, never from a token claim<br/>new accounts = viewer"]
    end
    subgraph Data["Untrusted data handling"]
        INJ["scan_for_injection + wrap_untrusted<br/>ticket text is data (N4)"]
        OUT["validate_customer_output (N5)"]
        MEMS["scrub() on memory notes (N7)"]
    end
    U --> Edge --> Auth --> RB
    Edge --> INJ --> OUT
    ANON -.->|"never service-role"| SBX["Supabase"]
```

Things that must never happen (CLAUDE.md §18.1): customer reply with internal URLs or secrets; unapproved refund/deletion/reset; viewer able to approve, reply or run; ticket text altering the workflow; secrets in memory notes; prod deployed with the dev var-file.

---

## 10. Observability

```mermaid
flowchart LR
    NODE["Every node, tool call, LLM call"] --> TR["WorkflowTracer<br/>(never raises)"]
    TR --> EV[("workflow_events<br/>node_started/completed, tool_called, llm_called,<br/>approval_requested/resolved, error, workflow_completed")]
    EV --> API["GET /tickets/{id}/events"]
    API --> UIP["Workflow panel: timing, tokens, est. cost"]
    LOG["JSON logs with request_id + workflow_id"] --> CWL["stdout → CloudWatch Logs (AWS)"]
    TR -.->|"LANGCHAIN_TRACING_V2"| LS["LangSmith (optional)"]
    HC["/health/live (no I/O) · /health/ready (db, redis, vector, llm)"]
```

Exposed: decisions, tool calls/results, evidence scores, timings, tokens, errors. Never exposed: raw prompts, chain-of-thought, other customers' data, secrets.

---

## 11. Local runtime (Docker Compose)

```mermaid
flowchart TB
    BR["Browser on host"]
    subgraph HOST["Host ports"]
        P3["3001 → 3000"]
        P8["8000"]
    end
    subgraph NET["Compose bridge network (service-name DNS)"]
        FE["frontend :3000<br/>node:22-alpine, non-root<br/>HEALTHCHECK /api/health"]
        BE["backend :8000<br/>python:3.12-slim, uid 10001<br/>HEALTHCHECK /health/live"]
        RD[("redis :6379")]
        QD[("qdrant :6333<br/>reserved, VECTOR_STORE=memory")]
    end
    V1[/"backend-data → /srv/data<br/>support.db + checkpoints.db"/]
    V2[/"redis-data"/]
    V3[/"qdrant-data"/]

    BR --> P3 --> FE
    BR -->|"NEXT_PUBLIC_API_URL=http://localhost:8000<br/>(the BROWSER calls the API, not the frontend container)"| P8 --> BE
    FE -.->|depends_on healthy| BE
    BE -->|"redis://redis:6379/0"| RD
    BE -.-> QD
    BE --- V1
    RD --- V2
    QD --- V3
```

Start order by health: redis, qdrant → backend → frontend. `NEXT_PUBLIC_*` values are inlined at build time, so the frontend image is rebuilt per environment.

---

## 12. AWS deployment (Terraform, `deployment/aws/`)

Resource files seen in the repo: `network.tf`, `alb.tf`, `ecs.tf`, `efs.tf`, `iam.tf`, `redis.tf`, `secrets.tf`, `main.tf` (ECR, KMS, log group, cluster). **Written, not applied.**

```mermaid
flowchart TB
    USER(["Users"]) -->|HTTPS 443| R53["Route 53 (optional)"]
    R53 --> ALB

    subgraph VPC["VPC"]
        subgraph PUB["Public subnets (multi-AZ)"]
            ALB["Application Load Balancer<br/>:80 → redirect 443 · :443 ACM cert<br/>SG: alb"]
            NAT["NAT Gateway + EIP"]
            IGW["Internet Gateway"]
        end
        subgraph PRIV["Private subnets (multi-AZ)"]
            FES["ECS Fargate service: frontend :3000<br/>default rule → frontend TG"]
            BES["ECS Fargate service: backend :8000<br/>rule /api/v1/*, /health*, /docs, /openapi.json<br/>desired count = 1 (see constraint)"]
            RDS[("ElastiCache Redis<br/>replication group, SG: redis")]
            EFS[("EFS + access point<br/>mounted at /srv/data<br/>checkpoints.db, SG: efs")]
        end
    end

    ALB -->|"SG alb → frontend"| FES
    ALB -->|"SG alb → backend"| BES
    BES -->|6379| RDS
    BES -->|2049 NFS| EFS
    BES -->|"443 via NAT"| NAT
    FES -->|"443 via NAT"| NAT
    NAT --> IGW

    NAT -.-> SUPA["Supabase Postgres (5432) + Auth"]
    NAT -.-> OAI["OpenAI API (443)"]

    ECR[("ECR: backend, frontend<br/>immutable tags = git SHA, scan on push")] --> FES
    ECR --> BES
    SM["Secrets Manager<br/>LLM_API_KEY, JWT_SECRET, DATABASE_URL,<br/>SUPABASE_JWT_SECRET, ..."] -->|"task def secrets[].valueFrom"| BES
    KMS["KMS key + alias"] -.-> SM
    KMS -.-> EFS
    IAM["IAM: execution role (pull + secrets)<br/>backend_task role · frontend_task role"] -.-> FES
    IAM -.-> BES
    FES & BES --> CW["CloudWatch Logs /clouddesk/env<br/>14 d dev, 90 d prod"]
```

### Cloud mapping

| Concept | AWS | Azure | GCP |
|---|---|---|---|
| Registry | ECR | ACR | Artifact Registry |
| Compute | ECS Fargate | Container Apps | Cloud Run |
| Entry / routing | ALB (path rules) | Ingress | Cloud Run URL / LB |
| Secrets | Secrets Manager | Key Vault | Secret Manager |
| Logs | CloudWatch | Log Analytics | Cloud Logging |
| Redis | ElastiCache | Azure Cache | Memorystore |

Supabase, Qdrant Cloud and the LLM API are external on every cloud. Azure/GCP roots are scaffolds only.

### Known constraints (runbook G1-G9)

| # | Constraint | Consequence |
|---|---|---|
| G5 | Workflow runs in-process via `BackgroundTasks`; checkpointer is a SQLite file | **Backend must stay at 1 task**; prod example `backend_count = 3` is unsafe. EFS keeps checkpoints across restarts. A Postgres checkpointer is future work |
| G2 | `langchain-openai` not in `uv.lock` | Add before using `LLM_PROVIDER=openai` |
| G3 | `asyncpg` not installed | Add before using Postgres `DATABASE_URL` |
| G4 | Embeddings only `fake` | OpenAI key is for chat only; keep `EMBEDDING_PROVIDER=fake` |
| G6 | `NEXT_PUBLIC_API_URL` baked at build | Decide the domain first; same-origin path routing on one ALB |
| G7 | `qdrant-client` not in lock | Use `VECTOR_STORE=memory` |
| G8 | Redis mandatory when deployed | ElastiCache, else fakeredis is per-process |
| G9 | `_deploy.yml` plan/apply have no artifact hand-off | Use the manual runbook path first, fix CI after |

---

## 13. Delivery pipeline (CI/CD and branching)

```mermaid
flowchart LR
    DEV(["Developer"]) --> FB["feature branch"]
    FB -->|PR| DEVB["development"]
    DEVB -->|promote| TST["testing"]
    TST -->|promote| MAIN["main"]

    subgraph PRCI["On every PR (GitHub Actions, not yet run)"]
        T1["test.yml<br/>ruff, pytest, npm lint/test/build"]
        T2["security.yml<br/>gitleaks, pip-audit, Trivy, checkov"]
        T3["docker-build.yml<br/>compose config + both builds"]
        T4["terraform-validate.yml<br/>matrix aws/azure/gcp"]
    end
    FB --> PRCI

    subgraph DEPLOY["_deploy.yml (reusable)"]
        D1["bootstrap-registry"] --> D2["build-and-push<br/>tag = git SHA"] --> D3["plan"]
        D3 --> GATE{{"staging/prod:<br/>GitHub Environment prod-apply<br/>required reviewers"}}
        GATE --> D4["apply"] --> D5["smoke_test.sh<br/>/health/live + /health"]
    end
    MAIN --> DEPLOY
    OIDC["Cloud auth: OIDC, no long-lived keys"] -.-> DEPLOY
    D2 --> ECR[("Registry")]
```

Scripts: `deployment/scripts/{deploy,build_and_push,smoke_test,rollback,destroy}.sh <cloud> <env>`; `--auto-approve` refused for staging and prod. Environments are var-files (`environments/{dev,staging,prod}/terraform.tfvars`), never copies of code.

---

## 14. Quality gates

```mermaid
flowchart TB
    subgraph Tests["make test: fully offline (fake LLM, fakeredis, temp SQLite, :memory: checkpoints)"]
        U["unit: guardrails, policy, rules, chunking"]
        AP["api: RBAC 403s, run→poll→complete, refund pause→approve,<br/>rejection→escalation, injection containment"]
        RG["rag: ingest, modes, cache, RRF, rerank"]
        AG["agents: one test per specialist"]
        WF["workflow: shape, routing, pause/resume, GDPR escalation"]
        DP["deployment: 19 hygiene tests"]
        FT["frontend: StatusPill, EmptyState, deriveSteps, api helpers"]
    end
    EV["evaluation (27 cases)"] --> GATE{"All thresholds met?"}
    M1["classification ≥ 0.80"] --> GATE
    M2["retrieval hit@3 ≥ 0.75"] --> GATE
    M3["escalation correctness ≥ 0.90"] --> GATE
    M4["citation rate ≥ 0.90"] --> GATE
    M5["grounding rate ≥ 0.90"] --> GATE
    GATE -->|no| FAIL["Build fails with missed case ids"]
    GATE -->|yes| OK["Merge allowed"]
```

Last recorded: backend 484 tests and frontend 64 tests passing locally; ruff, ESLint and `tsc` clean.

---

## 15. Optional: Agentic DevOps (Stage 17, separate component)

```mermaid
flowchart LR
    REQ["Deploy request"] --> DA["deployment-agent (LangGraph)<br/>../deployment-agent/"]
    DA --> CHK["Read-only checks:<br/>CI status, Terraform plan"]
    CHK --> RISK["Classify risk"]
    RISK --> HUM{"Human approval"}
    HUM --> SCR["Allow-listed scripts only<br/>no shell=True, no LLM-composed commands"]
    SCR --> AUD["Audit every decision"]
```

RBAC: viewer none · developer dev · release_manager dev/staging/prod · admin all. One session = one project + cloud + environment. Same principles as the support agent: policy outside the model, approval gates, audit trail.

---

## 16. Build evolution (14 phases, from `internal/`)

| Phase | Adds |
|---|---|
| 1-3 | Runtime skeleton, persistence + demo data, identity and request guards |
| 4-5 | Support API, knowledge pipeline (RAG) |
| 6-7 | Tools and policy, rules and guardrails |
| 8-9 | Specialist agents, LangGraph workflow and trace |
| 10-11 | Approval and escalation, memory |
| 12-13 | Console shell, ticket workflow screen |
| 14 | Evaluation thresholds, Dockerfiles, Compose, Terraform scaffolds, CI, hygiene tests |
| After | Supabase Auth, user-role admin, dashboard summary, landing page, AWS Terraform (in progress on `feat/aws_deployment`) |

## 17. Not built (as of CLAUDE.md)

`GET /settings`, `PATCH /escalations/{id}` (contract says `resolved`, enum says `closed`), `/mcp/tools` route, role-request flow, customer portal / inbound email, OpenAI embeddings, Postgres checkpointer, separate worker. Known oddity: the CD-1013 escalation `reason` holds the whole drafted reply instead of a policy reason.
