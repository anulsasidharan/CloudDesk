# Enhanced Prompt for Claude Code - CloudDesk Landing Page

## Context & Setup

You have access to the following documentation. Read it before planning:

- `@CLAUDE.md` - single source of truth for the product (requirements F1-F14, N1-N8, architecture, agents, guardrails, frontend conventions, honest-status rule)
- `@PLAN.md` - requirement catalog
- `@PLAN_PHASE.md` - the 13-phase build plan and current status
- `@MEMORY.md` - locked facts and honest status
- `@docs/API_CONTRACT.md` - routes and types
- `@docs/ARCHITECTURE.md` - component and infrastructure diagrams
- `@sample_data/` - demo tickets (CD-1001 to CD-1013), customers, knowledge base (15 articles)
- `@.cursor/skills/clouddesk-support/SKILL.md` and `@.cursor/rules/*` - agent procedure and development rules
- `@Internal_Documents/*` - any other internal documents
- `@.claude/rules/cost-and-delegation.md` - session and delegation rules (one topic per session, no edits to CLAUDE.md/rules/skills mid-session)

## Product Summary (use this as the baseline, verify against CLAUDE.md)

**CloudDesk - Autonomous Customer Support & Resolution Platform.**
An AI-powered support-resolution platform built around a fictional SaaS company, CloudDesk (team collaboration, cloud file storage, billing, workspaces, API access). It is used by **support agents**, not by customers directly. A ticket arrives, the platform investigates it and proposes a resolution, and a human approves anything that costs money or touches an account.

Pipeline every ticket goes through:

```text
Understand → Classify → Investigate → Retrieve → Troubleshoot → Decide → Resolve → Act → Escalate → Remember
```

Core differentiators to surface (all documented in CLAUDE.md):

- Six specialist agents orchestrated by a LangGraph workflow (Supervisor, Customer, Knowledge, Troubleshooting, Resolution, Escalation)
- **Rules first, LLM second** - policy cases (dispute, deletion, security, data loss, legal, enterprise outage) are decided by deterministic rules, never left to model probability
- **Human-in-the-loop approval gates** - refunds, setting resets, deletions and disputes never run unattended
- Cited, grounded answers from a hybrid RAG pipeline (semantic + BM25, reciprocal rank fusion, rerank)
- Prompt-injection defence (ticket text is data, never instruction) and output validation before any reply reaches a customer
- Full inspectability: every node, tool call and LLM call is traceable (timing, tokens, cost)
- Role-based access (viewer / agent / admin), audit log of every state-changing request, JWT auth, rate limiting, request IDs
- Customer memory across tickets (with secret scrubbing)
- Runs fully offline in `DEMO_MODE` with no API key; deployable as containers to AWS, Azure and GCP

## Objective

Create a comprehensive, production-quality landing page for CloudDesk. It is the primary marketing and informational hub for the product, with a crystal-clear problem statement and multiple strategic CTAs throughout.

## Honesty & Accuracy Rules (CRITICAL - non-negotiable)

CloudDesk is currently a demo/reference platform under construction (see CLAUDE.md section 15.1 and section 19). The landing page must **never overstate**:

- **No invented customers, logos, testimonials, awards, or case studies.** CloudDesk's "customer" in the demo is fictional. Use the 13 demo tickets as walk-throughs ("Demo scenario: CD-1002 refund") and label them clearly as demo scenarios.
- **No invented performance numbers.** Only use metrics that are documented: the evaluation thresholds (classification accuracy >= 0.80, retrieval hit-rate@3 >= 0.75, escalation correctness >= 0.90, citation rate >= 0.90, grounding rate >= 0.90) are **build-gating targets**, not measured production results. Present them as "quality gates enforced in CI" - not as customer outcomes.
- **No compliance claims we do not hold.** Do not claim SOC 2, ISO 27001, HIPAA, or GDPR certification. It is fine to state implemented controls (RBAC, audit log, RLS, secret scrubbing, injection defence, non-root containers) and that GDPR-style data-erasure requests are routed to escalation by policy.
- **Do not write "deployed", "live in production", or "passes in CI"** unless that is true at the time of building. Reflect the honest status in a visible "Project status" or "Built in the open" note where appropriate.
- **All integrations are mocks in v1** (no real emails or refunds). The page may say so plainly, positioned as "demo-safe by design".
- Market statistics (e.g. ticket-volume or cost-of-support figures) must be cited with a real source or omitted. If none can be verified, use qualitative pain points instead of numbers.
- Pricing: none is defined in the docs. Do **not** invent tiers. Default to a "Request a demo / Run the demo" model, and raise pricing as a question (see Questions section).

## Core Principles

### Problem-First Approach

CRITICAL: Anyone visiting the landing page must immediately understand:

- **What** specific problem the platform solves: support teams drown in repetitive tickets, and every ticket needs the same investigation (who is the customer, what plan, what does the documentation say, is there an incident, is this a policy case?) before anyone can reply
- **Who** faces it: support agents and team leads at SaaS companies; engineering and support-ops leaders; (secondary) developers evaluating agentic-AI architecture
- **Why** current solutions fall short: chatbots answer customers directly and hallucinate policy; fully autonomous bots issue refunds or touch accounts with no accountability; ticketing tools only route, they don't investigate; generic LLM wrappers can be prompt-injected through ticket text
- **How** CloudDesk is different: it investigates like a senior agent, cites its evidence, applies policy with deterministic rules, and stops for human approval before anything consequential

The problem statement must be prominent, clear, and relatable within the first 3 seconds of landing.

### Call-to-Action (CTA) Strategy

Multiple strategic CTAs throughout the page (not just one at the top). Each CTA must be contextually relevant to the section it appears in.

CTA types to include (adapt to what actually exists - never link to a destination that doesn't exist; use clearly-marked in-page anchors, the `/login` demo, or the GitHub repo):

- **Primary:** "Try the Live Demo" / "Run the Demo" (`/login` with demo users) / "Request a Demo"
- **Secondary:** "See How It Works", "Explore the Agents", "Read the Architecture", "View the API Contract"
- **Soft:** "Watch the Walkthrough" (only if a recording exists), "Contact the Team"
- **Developer-focused:** "View on GitHub" (`https://github.com/anulsasidharan/CloudDesk`), "Read the API Docs" (`docs/API_CONTRACT.md`), "Try the MCP Server", "Run `make demo`"

CTAs should showcase product capabilities (e.g. "Watch a refund pause for approval", "See a prompt injection get contained"), not generic "Sign Up" buttons.

## Requirements

### 1. Content Comprehensiveness

Review ALL available documentation to extract:

**Problem & Solution Framework**

- Pain points in support-ticket resolution (repetitive investigation, inconsistent policy application, risky automation, slow first response)
- Gaps in existing approaches (see "Why current solutions fall short" above)
- CloudDesk's approach: investigate, cite, apply policy, ask a human, remember
- Impact framing using the documented business success metrics: % tickets resolved without human edit, median time-to-first-response, escalation precision, refund approvals per week (never zero-touch). These are **tracked metrics, not claimed results**

**Product Intelligence**

- The 10-stage pipeline and the 6 specialist agents (what each does, which tools it may call)
- LangGraph workflow shape: routing to escalation, human approval (interrupt/resume), or direct execution
- RAG pipeline: chunking, hybrid retrieval, reciprocal rank fusion, rerank, cited evidence (`kb://slug#section`)
- Ticket categories (exactly 10): login_issue, billing, api_failure, workspace_permissions, storage_quota, integration, feature_request, account, security, other
- Severity levels (low / medium / high / critical) with reasons; channels (email, chat, web, API)
- Memory: short-term (Redis, 24 h) and long-term (customer notes, de-duplicated, scrubbed)
- Observability: workflow events, tool calls, evidence scores, node timings, token counts, estimated cost; optional LangSmith

**Business Information**

- Target roles: support agents, support team leads, support-ops/engineering leaders, platform/AI engineers
- Use cases drawn from the demo scenarios: SSO outage (CD-1001), refund with approval (CD-1002), API rate limit (CD-1003), storage quota (CD-1004), suspected breach (CD-1005), data loss (CD-1006), GDPR erasure (CD-1009), payment dispute (CD-1011), MFA lockout (CD-1012), prompt injection (CD-1013)
- Key benefits: faster, consistent, safer, auditable resolutions with humans in control
- Pricing: not defined (see questions)
- Testimonials / case studies: **none exist** - do not fabricate

**Technical Details**

- Architecture: Next.js 15 frontend → FastAPI backend → PostgreSQL/SQLite, Redis/fakeredis, Qdrant/in-memory, LLM provider (pluggable)
- API highlights from `docs/API_CONTRACT.md` (`/tickets`, `/approvals`, `/customers`, `/knowledge`, `/escalations`, `/agents`, `/audit`) and the read-only MCP tools server
- Security: JWT (Supabase-compatible), RBAC enforced server-side, rate limiting, X-Request-ID, audit log, Row-Level Security, secrets never in memory notes or logs, output validation, injection defence
- Deployment: Docker (non-root, health checks), Docker Compose, Terraform for AWS (ECS Fargate), Azure (Container Apps), GCP (Cloud Run), GitHub Actions CI (tests, gitleaks, pip-audit, Trivy, checkov). State honestly which are validated locally vs. needing cloud credentials
- Quality: evaluation thresholds that fail the build; fully offline test suite

### 2. Landing Page Structure

**Navigation Bar** (sticky): logo, anchors (Problem, Solution, How it works, Agents, Safety, Developers, FAQ), primary CTA "Try the Demo", skip-to-content link.

**Hero Section**

- Powerful headline focused on the problem solved (e.g. about resolving tickets with evidence and human approval, rather than guessing)
- Sub-headline explaining the pipeline in one sentence
- Primary CTA (highly visible) + secondary CTA (View on GitHub / See how it works)
- Hero visual: an illustrated or coded (not screenshot-faked) view of the ticket screen's three-column layout - messages, customer panel, workflow panel with steps, evidence and an approval prompt. It must reflect the real UI described in CLAUDE.md section 11
- Trust indicators: **only truthful ones** - e.g. "6 specialist agents", "10 ticket categories", "Human approval on every refund", "Runs offline - no API key needed", "Open repository"

**Problem Statement Section**

- Clear articulation of the problem and who feels it
- Qualitative pain points (and cited statistics only if verifiable)
- Visual representation: a "before" view of manual investigation across many tabs (customer record, billing, docs, incident page, past tickets)
- CTA: "See How CloudDesk Solves This"

**Why Existing Approaches Fall Short**

- Compact comparison: chatbots / full-autonomy bots / ticket routers / generic LLM wrappers vs. CloudDesk. Fair and factual, no named competitors

**Solution Overview**

- The pipeline as a visual flow (Understand → … → Remember)
- Key differentiators: rules-first policy, approval gates, cited evidence, inspectable runs
- CTA: "Explore the Agents" or "Watch a Ticket Get Resolved"

**Meet the Agents (Feature Showcase)**

- One card per specialist agent: role, what it reads, what it produces, tools it may call
- Feature blocks: hybrid RAG with citations, similar resolved cases, severity with reasons, deterministic action planning, customer memory, trace inspector
- Each feature gets its own micro-CTA (e.g. "See the evidence view")

**How It Works**

- Step-by-step flow with a LangGraph-style diagram: routing to escalation / approval / auto-execute
- The request flow in plain language (ticket in → workflow runs → pauses for approval → agent approves → reply sent)
- Integration points
- CTA: "Run the Demo" or "Read the Architecture"

**Safety & Control (Trust Section)** - the strongest differentiator, give it its own section

- Policy rules always win over the model
- Approval gates (refunds, resets, deletions, disputes)
- Prompt-injection containment (use CD-1013 as the example)
- Output validation (no internal URLs, secrets, or other customers' data in replies)
- RBAC (viewer cannot approve, reply or run), audit log, request IDs
- "Things that must never happen" rendered as guarantees backed by tests (only those actually covered by tests)
- CTA: "See a Prompt Injection Get Contained"

**Demo Scenarios / Use Cases**

- Cards for the demo tickets, grouped: auto-resolvable, approval-gated, auto-escalated, adversarial
- Each labelled **"Demo scenario"**, with the category, severity, and what the platform does
- CTA per scenario: "Run this scenario" (`make demo TICKET=CD-XXXX` or the live demo)

**For Developers / Technical Specifications**

- Architecture diagram (three tiers + data stores)
- Stack summary: Next.js 15, FastAPI, Pydantic v2, SQLAlchemy 2, LangGraph, Redis, Qdrant, PyJWT
- API groups and a short real request/response example taken from `docs/API_CONTRACT.md`
- MCP server (read-only tools) for external AI clients
- Pluggable providers (LLM, embeddings, vector store) and offline `fake` provider
- CTA: "Read the API Contract", "View on GitHub", "Try the MCP Server"

**Integration & Deployment**

- Supported deployment targets and container setup; honest status labels (Implemented / Validated locally / Needs cloud credentials / Deployed)
- CI and security scanning pipeline
- CTA: "View the Deployment Runbook"

**Quality & Evaluation**

- Evaluation thresholds that fail the build, test layers (unit, API, RAG, agents, workflow, evaluation, deployment)
- Presented as engineering rigour, not customer results

**Project Status / Roadmap (instead of fake social proof)**

- Honest "Where we are" block derived from the phase plan; what is implemented vs. planned. Real counts only
- This replaces testimonials, awards and logo walls. Leave a clearly commented, hidden-by-default slot for future real testimonials; do not render placeholders

**Pricing / Plans**

- Do **not** build tiers unless pricing is provided. Use a short "Get access" section (run locally, request a demo, contact the team) instead

**FAQ Section**

- Does it send real emails or issue refunds? (No - mocks in v1)
- Do customers talk to the AI directly? (No - agents use it)
- What stops the AI from issuing a refund by itself? (Approval gate + policy)
- How does it handle prompt injection?
- Can it run without an API key? (Yes - `DEMO_MODE`)
- Which LLMs / vector stores / clouds are supported?
- How are answers grounded and cited?
- What data does memory store (and never store)?
- Is it production-ready? (Honest status)
- CTA: "Still Have Questions? Contact the Team"

**Final CTA Section**

- Strong closing message tied to the problem
- Multiple options: Try the Demo, View on GitHub, Contact the Team
- Next steps clearly defined (e.g. `make setup` → `make demo`)

**Footer**

Team Credits:

- Team members: Sudhanshu, Anu L Sasidharan, Abhrajit Pal, Manish Mishra, Naveen Srikakolapu, Prodip Sarkar, Rajiv Ranjan, and Ruthvik Kumar
- Optional: role titles (only if provided - do not guess roles)

Legal & Policies:

- Privacy Policy and Terms (link to real pages only; if they don't exist, create minimal honest pages or flag as a question)
- Cookie Policy (only if cookies/analytics are used)
- Note that this is a demo/reference platform with fictional company data

Navigation:

- Product, How it works, Agents, Safety, Developers, FAQ
- Documentation (API Contract, Architecture), Support/Contact

Social & Community:

- GitHub repository (`https://github.com/anulsasidharan/CloudDesk`); other social links and newsletter only if real accounts exist

Company Information:

- Copyright notice, CloudDesk logo and branding, contact info (only if provided)

### 3. Design Requirements

**Hard constraints from CLAUDE.md section 11 (these override generic preferences)**

- Next.js 15 App Router, TypeScript, Tailwind
- **No UI component library**; hand-written components (reuse `frontend/components/ui/` where suitable)
- **No gradients**
- Backend is reached only via `frontend/lib/api.ts`; the landing page itself should be static and must not require the backend
- Never hold the service-role key in the frontend; `NEXT_PUBLIC_*` values are inlined at build time
- Keep nav declared in one place, following the existing pattern (`components/layout/nav.ts`)
- The landing page is public; the existing dashboard pages and auth flow must keep working and stay unaffected

**User Experience (UX) Excellence**

- Intuitive navigation and information flow
- Clear visual hierarchy guiding attention from problem to solution to proof to action
- Frictionless path from awareness to "Try the Demo"
- Accessibility compliance (WCAG 2.1 AA minimum): contrast, focus states, keyboard navigation, reduced-motion support, semantic landmarks, alt text, accessible diagrams
- Fast, responsive, performant on all devices

**Visual Design**

- Modern, professional, enterprise-SaaS polish, consistent with the existing console's look
- Solid colours only (no gradients); strong typography; deliberate whitespace
- Diagrams drawn as inline SVG/HTML (pipeline, graph routing, architecture) rather than stock imagery
- Micro-interactions and animations that explain, not decorate (e.g. workflow steps lighting up in sequence, an approval gate pausing the flow)
- Dark/light mode only if the existing console supports it

**Responsive Design**

- Mobile-first, tablet and large-desktop layouts, touch-friendly targets, adaptive diagrams (the three-column ticket view must degrade gracefully)

**Performance**

- Initial load under 3 s on a typical connection; good Core Web Vitals
- Optimised fonts and images (`next/image`, `next/font`), minimal client JS (prefer Server Components; hydrate only interactive pieces)
- Smooth scrolling and transitions with `prefers-reduced-motion` respected

**Polish & Production Quality**

- Consistent spacing, alignment and rhythm; professional copy
- No placeholder content or "lorem ipsum"; no fake data presented as real
- Error-free build (`npm run lint`, `npm run test -- --run`, `npm run build` must pass)
- Cross-browser compatibility

### 4. Technical Stack

The stack is largely fixed by CLAUDE.md. Specify and justify any choices within it:

- Framework: Next.js 15 App Router + TypeScript (fixed). Decide where the page lives (public `/` route group vs. separate marketing route) and how it coexists with the authenticated `(dashboard)` group
- Styling: Tailwind (fixed); design tokens in the Tailwind config
- Animation: CSS animations / `IntersectionObserver` first; propose a library (e.g. Framer Motion) only if justified against bundle size
- Component architecture: section components + shared primitives; reuse `components/ui/`
- Rendering: static generation for the landing page
- Build & deploy: existing `frontend/Dockerfile` (`output: "standalone"`, non-root, HEALTHCHECK `/api/health`); note the image is rebuilt per environment for `NEXT_PUBLIC_*`
- SEO: metadata API, Open Graph, `robots.txt`, `sitemap.xml`, JSON-LD (`SoftwareApplication` / `Organization`) - accurate fields only
- Testing: Vitest tests under `frontend/__tests__/` for new logic; accessibility checks

## Deliverable: Detailed Development Plan

DO NOT START DEVELOPMENT YET. First, create a comprehensive plan and save it to `docs/plans/landing-page.md` (per the `/plan` skill). It must include:

### 1. Documentation Analysis Summary

- Complete review of all documentation files listed above
- Key features and capabilities identified
- Problem statement and value proposition extraction
- Product positioning and messaging strategy
- Technical capabilities to highlight
- **Content gaps** (no pricing, no testimonials, no real market stats, no brand assets/logo, no legal text, no demo video, no social accounts)
- Assumptions being made, and claims deliberately avoided per the Honesty Rules

### 2. Information Architecture

- Landing page sitemap and section order
- Section-by-section breakdown: purpose, content outline and key messages, visual/component requirements, CTA placement and type, user-journey touchpoints
- Navigation structure and user-flow diagrams (visitor → demo login → ticket → approval)

### 3. CTA Strategy Map

- Full list of CTAs with destination, placement rationale and section
- Primary vs. secondary vs. tertiary hierarchy
- Copy and design variations
- Conversion funnel mapping (awareness → understanding → trust → try)
- Verify every destination exists or is flagged

### 4. Technical Architecture

- Stack with justification (within the CLAUDE.md constraints)
- Project structure and file organisation under `frontend/`
- Component hierarchy and reusability strategy
- State management (expected: none beyond local UI state)
- Third-party libraries (keep minimal) and dependency impact
- Asset requirements (logo, icons, diagrams, OG image) and who creates them
- API integration points (expected: none; static page; optional health/status read)
- Performance optimisation strategy

### 5. Design System Outline

- Brand identity and visual language consistent with the console
- Colour palette (solid colours, purpose/usage, contrast ratios)
- Typography scale and hierarchy
- Spacing/layout system (8pt grid)
- Component patterns: buttons (primary/secondary/tertiary), cards, agent cards, code blocks, pipeline and architecture diagrams, FAQ accordion, navigation, CTA blocks
- Animation and interaction patterns, including reduced-motion behaviour
- Responsive breakpoint strategy
- Accessibility features

### 6. Content Strategy

- Problem-statement messaging and headline options (2-3 variants)
- Feature descriptions and benefits
- Technical copy for developer sections
- CTA copy variations
- Demo-scenario card structure (replacing testimonials)
- FAQ outline
- Footer content and links
- A **claims register**: every factual claim on the page mapped to its source in the docs

### 7. Implementation Roadmap

- Phase 1: Setup and scaffolding (route, layout, tokens)
- Phase 2: Component development (atomic → complex)
- Phase 3: Content integration
- Phase 4: Styling and visual polish
- Phase 5: Animation and interactions
- Phase 6: Optimisation and testing
- Phase 7: Accessibility audit
- Phase 8: Final polish and deployment prep
- Detailed file structure and development sequence; each phase with files touched, tests added and exit criteria (mirroring `PLAN_PHASE.md` format)

### 8. SEO & Performance Strategy

- Meta tags and Open Graph data
- Structured data (Schema.org), accurate only
- Core Web Vitals approach
- Image optimisation (formats, lazy loading, responsive images)
- Code splitting and bundle budget
- Rendering strategy (SSG)
- Sitemap and robots.txt

### 9. Quality Assurance Plan

- Cross-browser and responsive testing
- Accessibility audit checklist (WCAG 2.1 AA)
- Performance benchmarks (Lighthouse targets)
- Verification that `npm run lint`, `npm run test -- --run` and `npm run build` pass, and that the existing dashboard and `make demo` are unaffected
- Content review against the Honesty Rules
- Link check (no dead CTAs)

### 10. Questions & Clarifications

Batch all questions into **one** message. At minimum, ask about:

- Where should the landing page live (`/` public route vs. separate site)?
- Pricing: should there be a pricing/"Get access" model, or none?
- Brand assets: logo, colours, fonts, OG image available?
- Is there a demo video, screenshots, or a hosted demo URL to link to?
- Legal pages: provide Privacy/Terms text or create minimal ones?
- Real social/contact links, newsletter provider, analytics (affects cookie policy)
- Team role titles for the footer credits
- Any verifiable market statistics the team wants cited
- Third-party service dependencies (analytics, forms, fonts)

## Presentation Format

Present the plan as a clear, well-organised document with:

- Executive summary at the top
- Clear headings and subheadings
- Wireframe descriptions (ASCII or text) for the hero, pipeline, agents and safety sections
- Tables (tech stack, CTA map, claims register, content gaps)
- Diagrams for architecture and user flows
- Bullet points for readability
- Code examples where relevant (route structure, component skeletons)

## Success Criteria

The landing page should:

- ✅ Immediately communicate the problem CloudDesk solves and for whom
- ✅ Guide visitors through a clear journey with strategic, working CTAs
- ✅ Look and feel like a polished, production-grade product
- ✅ Explain the pipeline, agents, safety model and architecture accurately, matching CLAUDE.md
- ✅ Make **no claim** that the documentation does not support (no fake customers, metrics, certifications or "deployed" statements)
- ✅ Follow project constraints: Next.js 15, TypeScript, Tailwind, no UI library, no gradients
- ✅ Work flawlessly on all devices and browsers and load fast
- ✅ Be accessible (WCAG 2.1 AA)
- ✅ Showcase the team and provide proper legal/social links
- ✅ Leave the existing dashboard, tests and `make demo` working
- ✅ Convert visitors into demo users and repository visitors
