# Plan: Real signup and login with Supabase Auth

Branch: `feat/supabase_auth` (off `development`). Status: **plan only. No code written.**
PRD rows: N1 (JWT auth), N6 (audit), section 2 roles, F12 (one-screen actions stay role-gated), section 18.1 ("a viewer able to approve, reply, or run a workflow").

---

## 0. Goal

Real users can sign up, confirm their email and sign in through Supabase Auth. The backend accepts the Supabase access token, maps the `sub` to a `profiles` row, and takes the role **only** from that row. New users are `viewer`. An admin changes roles in Settings, and each change is audited. Demo login stays, but only when `DEMO_MODE=true`, so `make test` and `make demo` keep working offline. Production runs `DEMO_MODE=false` through a `docker-compose.prod.yml` override that points at real Postgres, a real LLM and Qdrant.

### Locked decisions (from the request)

1. Supabase handles passwords, email confirmation and password reset. The frontend signs in with `@supabase/supabase-js`. The backend verifies the HS256 Supabase JWT with `SUPABASE_JWT_SECRET` (the setting already exists: `effective_jwt_secret`).
2. Open signup with a default role of `viewer`. Only an admin can change a role. **The role is read from `profiles.role` and never from token claims.** That includes `role`, `app_metadata.role` and `user_metadata.*`.
3. `POST /auth/demo-login` stays and returns 404 unless `DEMO_MODE=true`.

### Out of scope (follow-ups)

- Real embeddings. They are still `fake` only, so the prod override keeps `EMBEDDING_PROVIDER=fake`, and retrieval quality on Qdrant stays demo-grade. This needs a separate plan.
- Supabase asymmetric JWT signing keys (ES256/RS256 through JWKS). New Supabase projects default to these. This plan relies on the **legacy JWT secret** (HS256). See Risk R1.
- Cloud wiring (Terraform secrets for `SUPABASE_JWT_SECRET`, and CI build args for `NEXT_PUBLIC_SUPABASE_*`). This plan only writes the follow-up note.
- Disabling or deleting users. In v1 an admin can only demote someone to `viewer`.

---

## 1. Findings that shape the plan

| # | Finding (file) | Consequence |
|---|---|---|
| a | `core/security.py::_role_from_claims` trusts the top-level `role` claim and `app_metadata.role`. | Violates decision 2. Remove it. `decode_token` returns identity only, and the role comes from the DB. |
| b | `api/auth.py::me` falls back to trusting the token when no profile exists. | Remove the fallback. Provisioning guarantees a profile. |
| c | `middleware/audit.py` records `actor_role` from `decode_token`. A Supabase token would be logged as `viewer` or with a wrong role. | The middleware reads the resolved user from `scope["state"]["auth_user"]`, which `get_current_user` sets, and falls back to token identity with `actor_role=None`. |
| d | `get_session` commits at the end of the request and rolls back on `HTTPException`. | Provisioning must use its own `session_scope()`. Otherwise a 403 on the first request would roll back the new profile. |
| e | `tests/unit/test_schema_parity.py::test_migrations_cover_the_schema` requires `0002_row_level_security.sql == rls_policies.sql` byte for byte. | Leave `rls_policies.sql` unchanged. Profiles already has `profiles_read_own` (select only) and no authenticated insert/update policy, so it is default-deny. The new trigger goes in `0003` and `schema.sql`. |
| f | `test_rls_grants_nothing_to_anon` scans only `rls_policies.sql`. | The `revoke ... from anon` for the trigger function lives in `0003` and `schema.sql`, which is allowed. |
| g | `schema.sql` `profiles.role` is `NOT NULL` with no DB default. `profiles.id` is `varchar(36)` with no FK to `auth.users`. | The trigger inserts `'viewer'` explicitly as `new.id::text`. Do not add an FK, because the SQLite demo has no `auth` schema. |
| h | There is no `.env.example` (Glob found none; the hygiene test skips). `.claude/settings.json` denies `Read(./.env.*)`. | Create it with Write. The implementer cannot Read it back. `test_env_example_lists_every_setting` becomes active, so every `Settings` field must be listed. |
| i | The backend has no `/settings`, `/audit`, `/dashboard`, `/agents` or `/escalations` routers. The Settings page calls `api.settings()`, which 404s and shows "Not available yet". | The new Users and roles card must render on its own and must not sit inside the `DataState` for `api.settings()`. |
| j | Many protected routes import `require_role` from `core/security.py`: tickets, approvals, customers, knowledge and the test probes. | Keep the `require_role(minimum)` signature and location (CLAUDE.md section 2). Only its inner dependency changes. |
| k | `database/seed.sql` inserts demo profiles, including an admin. | Never apply it to prod. If it was applied, those rows cannot be claimed: a Supabase `sub` never equals the seeded ids, and the email conflict returns 409 (step 3). Document this. |

### Layering choice

`get_current_user` must now read and write `profiles`. It stays in `core/security.py` and calls `ProfileRepository` (repositories own SQL). The policy constants (`DEFAULT_SIGNUP_ROLE = viewer`, rejecting anonymous users, requiring an email) stay in `core/security.py`. Core still never imports `agents/` or `services/`, and `repositories/` does not import `core.security` (checked), so there is no import cycle. Note this choice in `docs/ARCHITECTURE.md`.

---

## 2. Contract (frozen first; every track codes against it)

### Auth (changed)

- `POST /auth/demo-login` is unchanged and returns 404 unless `DEMO_MODE=true`.
- `GET /auth/me` returns `User`. It accepts demo tokens and Supabase access tokens. The first valid Supabase token for an unknown `sub` creates a `viewer` profile.
  - 401: missing, invalid or expired token, wrong `aud`, or a wrong `iss` when `SUPABASE_URL` is set.
  - 403 `"Anonymous sessions are not allowed"`: `is_anonymous=true`.
  - 403 `"An email address is required"`: no `email` claim.
  - 409 `"Profile conflict: contact an administrator"`: the email already belongs to a profile with a different id. Never link by email.
- `User = { id, email, full_name, role, avatar_url? }`. Add `avatar_url: str | None = None` to `schemas/auth.py` and `types.ts` to match the existing contract text.

### Users (new, admin only)

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/users?search=&page=&page_size=` | – | `Page<User>` (`{items, total}`), sorted by email |
| PATCH | `/users/{id}/role` | `{ role: "viewer"\|"agent"\|"admin" }` (`extra="forbid"`) | `User` |

Errors: 401 without a token, 403 for anyone below admin, 404 for an unknown user, 422 for a bad role, and 409 `"Cannot remove the last admin"` when the change would leave zero admins (self-demotion included). Changing a user to the same role returns 200 with no audit detail change.

### New environment variables

| Name | Where | Purpose |
|---|---|---|
| `SUPABASE_URL` | backend | Optional. When set, `iss` must equal `{SUPABASE_URL}/auth/v1`. |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | frontend build args | supabase-js client. Empty means demo-only login UI. |
| `NEXT_PUBLIC_DEMO_MODE` | frontend build arg | `true` shows the demo buttons. The backend still decides with a 404. |

The service-role key is **never** a frontend variable.

---

## 3. Ordered steps

### Step 0: Prerequisites (sequential, between sessions, done by the user)

Per `.claude/rules/cost-and-delegation.md`, CLAUDE.md is not edited mid-session. Before implementing, the user updates:

- **CLAUDE.md:**
  - s2: role source is `profiles`, signup defaults to `viewer`.
  - s9: JWT accepts Supabase tokens, role from DB, `iss` check, demo login is DEMO_MODE only.
  - s10.1: add `SUPABASE_URL`.
  - s11: add pages `/signup`, `/auth/callback`, `/forgot-password`, `/reset-password`, and the env vars.
  - s12: add the `/users` group.
  - s1 non-goals: auth emails are sent by Supabase, not by our code.
- **MEMORY.md:** record the locked decisions with the date.

### Step 1: Contract docs and types (sequential, blocks everything)

Files:
- `docs/API_CONTRACT.md`: Auth section, new Users section, a note on token sources.
- `backend/app/schemas/auth.py`: `User.avatar_url`, `RoleUpdate(role: Role)` with `extra="forbid"`.
- `backend/app/schemas/users.py`, or reuse `Page` if `schemas/common.py` has one (check).
- `frontend/lib/types.ts`: `User.avatar_url?`, `RoleUpdate`.

### Step 2: Settings and runtime guard (backend)

- `backend/app/core/config.py`:
  - Add `supabase_url: str = ""`.
  - Add a property `jwt_issuer -> f"{supabase_url.rstrip('/')}/auth/v1" or None`.
- New `backend/app/core/runtime_checks.py` with `validate_runtime(settings)`. Call it from the `main.py` lifespan before `create_tables()`. It raises on:
  - `DEMO_MODE=true` with `ENVIRONMENT` in {`staging`, `production`, `prod`}. Demo login would mint admin tokens.
  - `DEMO_MODE=false` with no `effective_jwt_secret`.
  - `ENVIRONMENT=production` with `JWT_SECRET` equal to the compose dev fallback.

### Step 3: Security core (backend, depends on 2)

- `backend/app/core/security.py`:
  - `decode_token(token) -> TokenClaims(id, email, full_name_hint, is_anonymous)`. It verifies HS256, `aud=authenticated`, requires `exp` and `sub`, and verifies `iss` when `settings.jwt_issuer` is set. It allows 30 s of leeway for clock skew. `full_name_hint` is `user_metadata.full_name`, a string truncated to 255 characters that is display only.
  - Delete `_role_from_claims`. `create_access_token` keeps its `role` claim for demo tokens. That claim is ignored on read and kept only so existing token-shape tests still pass.
  - `AuthUser(id, email, role)` and `has_role` are unchanged.
  - `async get_current_user(request, credentials)`:
    1. Decode the token. On `TokenError` return 401.
    2. Reject anonymous sessions (403) and a missing email (403).
    3. `async with session_scope()`: `ProfileRepository.get_or_provision(id, email, full_name, default_role=DEFAULT_SIGNUP_ROLE)`.
    4. Map an email conflict to 409.
    5. Build `AuthUser` with `role=profile.role`.
    6. Set `request.state.auth_user = user`.
  - `require_role` keeps the same signature and now depends on the async `get_current_user`.
- `backend/app/repositories/people.py` (`ProfileRepository`):
  - `get_or_provision`: select by id. If missing, insert inside a SAVEPOINT. On `IntegrityError`, re-select by id: if found, return it (lost race); otherwise the email collided, so raise `ProfileConflictError`. When the profile exists and the token email differs, update `profile.email` only if no other row holds that email.
  - `page(search, limit, offset)`, `count_by_role(role)` and `set_role(id, role)`. `set_role` is a conditional UPDATE so that two admins demoting each other cannot leave zero admins: check the count inside the same transaction, and on Postgres use `SELECT ... FOR UPDATE` on admin rows.
- On first provisioning, write an audit row through `AuditRepository` in the same `session_scope` with `actor_id=user id`, `method="EVENT"`, `path="/auth/provision"`, `status_code=201`, `detail={"event":"profile_provisioned","role":"viewer"}`.

### Step 4: Auth route and audit middleware (depends on 3)

- `backend/app/api/auth.py`: `/me` returns the profile for `caller.id` and no longer has a token-trust fallback.
- `backend/app/middleware/audit.py`:
  - Prefer `scope["state"]["auth_user"]` for `actor_id`, `email` and `role`. The fallback is `decode_token` identity with `actor_role=None`.
  - Merge `scope["state"].get("audit_detail")` (a dict set by routes) into `detail`. Keep one row per request.

### Step 5: Users admin API (depends on 3)

- New `backend/app/services/user_service.py`:
  - `list_users`.
  - `change_role(session, caller, user_id, role)`. It enforces the last-admin rule and returns `(user, previous_role)`.
- New `backend/app/api/users.py`:
  - Both routes use `require_role(Role.ADMIN)`.
  - PATCH sets `request.state.audit_detail = {"event":"role_changed","target_user_id","from","to"}`.
- `backend/app/main.py`: `include_router(users_router, prefix="/api/v1")`.

### Step 6: Database migration (independent of 2-5)

- New `database/migrations/0003_auth_profile_provisioning.sql`, additive. It creates `public.handle_new_auth_user()`:
  - `security definer`, `set search_path = ''`.
  - Inserts `(new.id::text, lower(new.email), coalesce(nullif(left(new.raw_user_meta_data->>'full_name',255),''), split_part(new.email,'@',1)), 'viewer')` with `on conflict do nothing`.
  - **Never reads a role from `raw_user_meta_data` or `raw_app_meta_data`.**
  - Followed by `revoke execute ... from public, anon, authenticated`.
  - The trigger `after insert on auth.users` is created inside a `DO` block only when `to_regclass('auth.users') is not null`, so plain Postgres still applies the migration.
  - A comment states that RLS on `profiles` is unchanged: authenticated users can select their own row and have no insert or update policy, so they cannot change their role through the Data API.
- `database/schema.sql`: append the same function and guarded trigger under a "Supabase Auth integration" heading.
- `rls_policies.sql` and `0002` are **unchanged**.

### Step 7: First-admin bootstrap (depends on 3 for the repository)

- New `scripts/set_role.py --email <e> --role <r>`.
  - The operator runs it with DB access. It uses `ProfileRepository.set_role` and writes an audit row (`method="CLI"`, `actor_email="system:cli"`, `detail` event `role_changed`).
  - It refuses to remove the last admin.
- `Makefile`: `set-role` target (`EMAIL=`, `ROLE=`).
- Documented flow: sign up in prod, confirm the email, call `/auth/me` once (or rely on the trigger), then run `make set-role EMAIL=... ROLE=admin`.

### Step 8: Frontend auth plumbing (depends on 1 only)

- `frontend/package.json`: add `@supabase/supabase-js` as the only new dependency, plus the lock file. Do not add `@supabase/ssr`: there is no server-side session and every page is a client component.
- New `frontend/lib/supabase.ts`:
  - `getSupabase()` is a lazy singleton built from `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. It returns `null` when either is empty.
  - Options: `flowType: "pkce"`, `persistSession: true`, `autoRefreshToken: true`.
  - `SUPABASE_ENABLED` and `DEMO_ENABLED` (`NEXT_PUBLIC_DEMO_MODE === "true"`).
- `frontend/lib/api.ts`. This is still the only backend client; supabase-js talks only to Supabase Auth.
  - `getAccessToken(): Promise<string|null>` returns the demo token from `localStorage` if present, else the Supabase session `access_token`.
  - `request()` awaits it.
  - On 401 in Supabase mode, run one `refreshSession()` and retry once. Then `signOut()`, `clearToken()` and `redirectToLogin("expired")`.
  - Add `api.users(q)` and `api.setUserRole(id, role)` (PATCH).
  - Keep `login` (demo) unchanged.
- `frontend/components/layout/AuthProvider.tsx`:
  - The guard uses `await getAccessToken()`.
  - `logout` signs out of Supabase and clears the demo token.
  - Subscribe to `onAuthStateChange` and redirect on `SIGNED_OUT`.

### Step 9: Frontend pages (depends on 8)

- `frontend/app/login/page.tsx`:
  - Email and password form (`signInWithPassword`) when `SUPABASE_ENABLED`.
  - Demo buttons only when `DEMO_ENABLED`.
  - Links to `/signup` and `/forgot-password`.
  - New reasons: `confirm_email`, `password_updated`.
  - Errors come from Supabase messages and never echo the password.
- New `frontend/app/signup/page.tsx`:
  - Fields: full name, email, password, confirm password.
  - Calls `signUp({ email, password, options: { emailRedirectTo: SITE_URL + "/auth/callback", data: { full_name } } })`.
  - **No role field.**
  - Afterwards it shows "check your email".
- New `frontend/app/auth/callback/page.tsx`: `exchangeCodeForSession` from the URL code, then `/dashboard`. Errors go to `/login?reason=link_invalid`.
- New `frontend/app/forgot-password/page.tsx` (`resetPasswordForEmail`) and `frontend/app/reset-password/page.tsx` (`updateUser({ password })`).
- `frontend/app/robots.ts` and `sitemap.ts`: disallow and exclude the new auth pages.

### Step 10: Settings user-role UI (depends on 8)

- New `frontend/components/settings/UserRoles.tsx`, visible to admin only:
  - Search box and paginated table (email, name, role, change).
  - A role `<select>` with an explicit Save button and a confirmation prompt.
  - The caller's own row is disabled for demotion. The backend 409 is shown inline.
  - It is independent of `api.settings()`.
- `frontend/app/(dashboard)/settings/page.tsx`: render `UserRoles` above the runtime cards, outside that `DataState`.

### Step 11: Containers and env (depends on 2 for the final Settings field list)

- `frontend/Dockerfile` build stage: `ARG NEXT_PUBLIC_SUPABASE_URL=""`, `ARG NEXT_PUBLIC_SUPABASE_ANON_KEY=""`, `ARG NEXT_PUBLIC_DEMO_MODE=true` and `ARG NEXT_PUBLIC_SITE_URL=http://localhost:3000`, each passed to `ENV`. No service-role variable.
- `docker-compose.yml`:
  - Frontend `build.args` adds the three Supabase and demo args with `${VAR:-}` defaults. Base compose stays demo: `DEMO_MODE "true"`, `NEXT_PUBLIC_DEMO_MODE` true.
  - Backend adds `SUPABASE_JWT_SECRET: ${SUPABASE_JWT_SECRET:-}` and `SUPABASE_URL: ${SUPABASE_URL:-}`.
- New `docker-compose.prod.yml` override, used with `docker compose -f docker-compose.yml -f docker-compose.prod.yml up`:
  - **Backend:** `DEMO_MODE "false"`, `ENVIRONMENT production`, `DATABASE_URL: ${DATABASE_URL:?set postgresql+asyncpg://...}`, `SUPABASE_JWT_SECRET: ${SUPABASE_JWT_SECRET:?}`, `SUPABASE_URL: ${SUPABASE_URL:?}`, `JWT_SECRET: ${JWT_SECRET:?}` (no dev fallback), `CORS_ORIGINS: ${CORS_ORIGINS:?}`, `LLM_PROVIDER: ${LLM_PROVIDER:?}`, `LLM_API_KEY: ${LLM_API_KEY:?}`, `LLM_MODEL: ${LLM_MODEL:?}`, `VECTOR_STORE qdrant`, `QDRANT_URL: ${QDRANT_URL:-http://qdrant:6333}`, `QDRANT_API_KEY: ${QDRANT_API_KEY:-}`, `EMBEDDING_PROVIDER fake` (commented: follow-up), `CHECKPOINT_DB_PATH /srv/data/checkpoints.db`.
  - **Frontend args:** `NEXT_PUBLIC_DEMO_MODE "false"`, `NEXT_PUBLIC_SUPABASE_URL: ${...:?}`, `NEXT_PUBLIC_SUPABASE_ANON_KEY: ${...:?}`, `NEXT_PUBLIC_API_URL: ${...:?}`, `NEXT_PUBLIC_SITE_URL: ${...:?}`.
  - No new services, no inline secrets.
  - Note: `VECTOR_STORE=qdrant` needs `qdrant-client`, which MEMORY Phase 5 says is not a dependency. Verify it, and add it to `pyproject.toml`/`uv.lock` in this step if it is missing. That is a lock-file change, so it is sequential.
- New `.env.example` at the repo root. It lists every `Settings` field with placeholders and a comment block for prod. Write only: the deny rule blocks Read. If Write is also blocked, hand the content to the user.
- New `frontend/.env.example` (`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_DEMO_MODE`). Same permission caveat.

### Step 12: Docs and status (last, sequential)

- `docs/ARCHITECTURE.md`: auth sequence (browser to Supabase Auth, token to backend, profile lookup or provision, role), the layering note, and the trigger.
- `internal/AWS_Terraform_Deployment_Runbook.md`: Supabase setup section with the dashboard checklist:
  - Email confirmations ON, anonymous sign-ins OFF.
  - Site URL and redirect URL `<site>/auth/callback`.
  - Legacy JWT secret copied to `SUPABASE_JWT_SECRET`.
  - Custom SMTP for production. The default sender is rate-limited.
  - Minimum password length.
  - Apply migrations 0001-0003 and **not** `seed.sql`.
  - First-admin `make set-role`.
- `MEMORY.md` honest status: implemented, validated locally (offline only), **never run against a real Supabase project**, and not deployed.
- `PLAN.md` / PRD test mapping: N1 and N6 rows point to the new tests.

---

## 4. Tests to add (all offline; no Supabase network)

Test tokens are signed locally with `jwt.encode` using `get_settings().effective_jwt_secret`. In tests that is `JWT_SECRET`, because `SUPABASE_JWT_SECRET=""` in conftest. Add a helper `tests/auth_helpers.py::supabase_token(sub, email, *, app_metadata=None, user_metadata=None, role="authenticated", is_anonymous=False, iss=None, exp_delta=3600)`.

Isolation: the session-scoped DB is shared, so role-mutation tests must use **fresh `uuid4()` users**. They must never change Sam, Vic or the demo admin, whom the session fixtures rely on.

### `tests/unit/test_security.py` (update)

- Round trip returns identity (id, email).
- Role ladder tested on `AuthUser` directly.
- Replace `test_supabase_style_token_maps_app_metadata_role_else_viewer` with `test_token_role_claims_are_ignored`: `decode_token` exposes no role at all.
- Anonymous flag parsed.
- `iss` enforced when `SUPABASE_URL` is set (monkeypatch plus `cache_clear`), ignored when unset.
- 30 s leeway accepted, 120 s past expiry rejected.

### `tests/unit/test_runtime_checks.py` (new)

- `DEMO_MODE=true` with production raises.
- No secret with `DEMO_MODE=false` raises.
- The dev fallback secret in production raises.
- The demo config passes.

### `tests/unit/test_repositories.py` (add)

- `get_or_provision` creates a viewer.
- A second call creates no duplicate.
- A lost race (pre-insert the same id) returns the existing row.
- An email held by another id raises `ProfileConflictError`.
- `count_by_role` and `set_role`.

### `tests/api/test_supabase_auth.py` (new)

1. New `sub` goes through `/auth/me` and gets 200, role `viewer`, exactly one profile row, and one `profile_provisioned` audit row.
2. **Self-assignment is impossible:** a token with `role="admin"`, `app_metadata.role="admin"` and `user_metadata.role="admin"` still returns `viewer`. Then:
   - `POST /tickets/CD-1001/run`, `POST /tickets/{id}/reply` and `POST /approvals/{id}/approve` return 403.
   - `PATCH /users/{id}/role` returns 403.
3. The DB is the authority: a validly signed token for Vic's profile id carrying `role:"admin"` gets 403 on an admin route.
4. Promotion takes effect without a new token: an admin sets a fresh user to `agent`, and the same token now passes an agent route.
5. An anonymous token returns 403, a token with no email returns 403, and an email conflict with a demo profile under a different `sub` returns 409.
6. With `DEMO_MODE=false` (own `TestClient(create_app())`, monkeypatch plus `cache_clear`): `/auth/demo-login` returns 404 while a Supabase token returns 200 on `/auth/me`.
7. The audit row for a request made with a Supabase token records `actor_role` from the profile, not `"authenticated"`.

### `tests/api/test_users_admin.py` (new)

- `GET /users`: admin 200 with `{items,total}`, agent 403, viewer 403, no token 401. Search filters.
- `PATCH /users/{id}/role`:
  - admin 200
  - bad role 422
  - extra field (for example `email`) 422
  - unknown id 404
  - agent 403
- Last-admin protection (use a temporary DB with one admin, or demote down to one) returns 409, and the role is unchanged afterwards.
- The audit row has `detail` containing `event=role_changed`, `target_user_id`, `from`, `to` and `actor_role=admin`.
- `test_auth_and_audit.py` keeps passing unchanged. It proves demo login, the viewer 403s and the middleware order.

### `tests/unit/test_schema_parity.py` (add)

- `0003` exists and contains `security definer` and `set search_path = ''`.
- It inserts the literal `'viewer'`.
- It never references `raw_app_meta_data` and never reads a `role` key from `raw_user_meta_data`.
- It is guarded by `to_regclass('auth.users')`.
- The function body appears in `schema.sql`.
- `rls_policies.sql` has no `insert`/`update`/`all` policy for `authenticated` on `profiles`.

### `tests/deployment/test_deployment_hygiene.py` (add)

- The frontend Dockerfile declares `ARG NEXT_PUBLIC_SUPABASE_URL` and `ARG NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- No `SERVICE_ROLE` string appears in `frontend/` or in the compose frontend service.
- Compose frontend args include both Supabase vars.
- `docker-compose.prod.yml` (YAML parse):
  - Backend `DEMO_MODE == "false"`; `DATABASE_URL`, `SUPABASE_JWT_SECRET` and `JWT_SECRET` use `:?` (required, no fallback).
  - `VECTOR_STORE == "qdrant"`.
  - `LLM_PROVIDER` has no `fake` default.
  - Frontend `NEXT_PUBLIC_DEMO_MODE == "false"`.
  - No new services.
- `docker compose ... config -q` only when docker is on PATH (skip otherwise).
- `.env.example` coverage (existing test, now active).
- `frontend/.env.example` lists the five `NEXT_PUBLIC_*` vars.

### `frontend/__tests__/` (vitest; `vi.mock("@supabase/supabase-js")`)

- `auth.test.ts`: `getSupabase()` is null without env. `getAccessToken` prefers the demo token, else the session token.
- `api.test.ts` (add): in Supabase mode a 401 triggers one refresh and a retry; a second 401 signs out and redirects. Demo-mode behaviour is unchanged.
- `login.test.tsx`: the form renders only with the Supabase env, the demo buttons only with `NEXT_PUBLIC_DEMO_MODE=true`, and the password is never shown in the error text.
- `signup.test.tsx`: there is no role input. `signUp` is called with `options.data` exactly `{ full_name }` and with `emailRedirectTo` ending in `/auth/callback`.
- `userRoles.test.tsx`: renders for admins only, the own-row demotion is disabled, Save calls `api.setUserRole`, and a 409 message is shown.

Commands to be green at the end:
- `.venv/Scripts/python.exe -m pytest -q`
- `ruff check .`
- `cd frontend && npm run lint && npm run test -- --run && npm run build`
- `scripts/demo.py CD-1002` (`make demo`)
- `docker compose config -q`
- `docker compose -f docker-compose.yml -f docker-compose.prod.yml config -q`, which needs the required vars exported, so it is only possible when docker is available.

---

## 5. Parallel vs sequential

| Wave | Work | Mode | File scope (one worktree each) |
|---|---|---|---|
| 0 | Step 0 (CLAUDE.md, MEMORY.md) | sequential, user, between sessions | `CLAUDE.md`, `MEMORY.md` |
| A | Step 1 contract | sequential | `docs/API_CONTRACT.md`, `backend/app/schemas/{auth,users}.py`, `frontend/lib/types.ts` |
| B1 | Steps 2, 3, 4, 5, 7 (in that order inside the track) | parallel with B2 and B3 | `backend/app/{core,repositories,api,services,middleware,main.py}`, `scripts/set_role.py`, `Makefile`, `tests/unit/test_security.py`, `test_runtime_checks.py`, `test_repositories.py`, `tests/api/test_supabase_auth.py`, `test_users_admin.py`, `tests/auth_helpers.py` |
| B2 | Step 6 migration | parallel | `database/migrations/0003_*.sql`, `database/schema.sql`, `tests/unit/test_schema_parity.py` |
| B3 | Steps 8, 9, 10 | parallel | `frontend/**` except `types.ts`, `Dockerfile` and `.env.example`; includes `package.json` and `package-lock.json` |
| C | Step 11 containers and env | sequential after B1 (needs the final `Settings` fields) and B3 (frontend env names) | `frontend/Dockerfile`, `docker-compose.yml`, `docker-compose.prod.yml`, `.env.example`, `frontend/.env.example`, `tests/deployment/*`; `pyproject.toml`/`uv.lock` if `qdrant-client` is added |
| D | Step 12 docs and status, full test run, review | sequential | `docs/ARCHITECTURE.md`, runbook, `MEMORY.md`, `PLAN.md` |

Run at most 3 at once (B1, B2, B3). They share no files, migration or lock file. Commit one step per commit after review and green tests.

---

## 6. Risks

| # | Risk | Mitigation |
|---|---|---|
| R1 | New Supabase projects sign with asymmetric keys (ES256 via JWKS). An HS256-only backend would reject every token. | Use the project's legacy JWT secret for now and say so in the runbook. Follow-up: an optional `SUPABASE_JWKS_URL` path in `decode_token` (PyJWT `PyJWKClient`), cached and tested offline with a local key pair. |
| R2 | Role escalation through token claims or the Data API. | Role comes from the DB only (tests 2 and 3). The trigger hard-codes `'viewer'`. There is no authenticated insert/update RLS policy on `profiles`, and a schema test enforces that. |
| R3 | Demo login left on in prod mints admin tokens. | `validate_runtime` refuses to boot; the prod override pins `DEMO_MODE=false`; test 6. |
| R4 | Account takeover by matching an existing profile email. | Never link by email. A conflict returns 409 and an admin resolves it. Email confirmation is required in the Supabase config. |
| R5 | Provisioning rolled back by a failing request, or duplicated by concurrent first requests. | Separate `session_scope`; SAVEPOINT plus re-select on `IntegrityError`; repository race test. |
| R6 | Locking out all admins. | Last-admin 409 in the API and CLI, checked in one transaction. `make set-role` is the recovery path. |
| R7 | One extra DB read per authenticated request. | Single primary-key lookup. No cache, so role changes apply immediately. Revisit if latency matters. |
| R8 | Shared test DB: role tests mutate the demo users the session fixtures depend on. | Fresh uuid users only (section 4). |
| R9 | `.env.example` and `frontend/.env.example` cannot be Read (deny rule) and may not be writable. | Write once from the Settings field list. If blocked, hand the content to the user, as Phase 12 did. |
| R10 | `VECTOR_STORE=qdrant` was never run, and `qdrant-client` may be missing. Fake embeddings in prod. | Verify in wave C. Honest status says prod retrieval uses fake embeddings until the embeddings follow-up. |
| R11 | Supabase default SMTP is rate-limited and sends only to team members. | Runbook: configure custom SMTP before opening signup. |
| R12 | Stale profile email after a user changes it in Supabase. | Sync on mismatch when the new email is free; otherwise keep the old email and log a warning. |
| R13 | `NEXT_PUBLIC_*` values are inlined at build time, so a wrong build ships demo buttons to prod. | Prod override args are required (`:?`). `NEXT_PUBLIC_DEMO_MODE=false` in prod. The backend still 404s demo login. |

---

## 7. Open questions (defaults apply if unanswered)

1. First-admin bootstrap: **CLI `make set-role`** (default), or a `BOOTSTRAP_ADMIN_EMAILS` env that auto-promotes on first provision?
2. Keep the DB trigger in addition to backend provisioning? **Yes.** Users appear in the admin list as soon as they confirm, without an API call.
3. Include the forgot-password and reset-password pages in this change? **Yes** (small; Supabase does the work).
4. JWKS support (R1) now or as a follow-up? **Follow-up**, if the project still exposes the legacy JWT secret.
