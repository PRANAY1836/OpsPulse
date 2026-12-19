# OpsPulse — Incident Tracking & MTTR Dashboard

> A full-stack **MERN** application that helps small DevOps / engineering teams **report, track and resolve production incidents** and measure how fast they recover (**MTTR – Mean Time To Resolve**).

**Live Demo:** https://opspulse-wsof.onrender.com *(Demo login: `demo@opspulse.dev` / `Password123!` — hosted on Render's free tier, so the first request after inactivity may take ~30–50 seconds to wake up.)*

![OpsPulse dashboard](docs/screenshots/dashboard.jpg)

---

## 1. Project name & description

**OpsPulse** solves a practical problem: in small teams, incidents ("checkout is down", "DB CPU at 95%") get reported in chat, and then they get lost. Nobody knows who owns an incident, what has already been tried, or whether things are getting better or worse over time.

OpsPulse gives the team one place to:

- **report** an incident with a severity (SEV1–SEV4), the affected service and an owner,
- move it through a **clear lifecycle** (`open → investigating → monitoring → resolved`) with an **audit timeline** of every change and note,
- **export** filtered incident views to CSV safely, and
- see a **dashboard** with active incidents, the noisiest services, a 7-day trend and **MTTR per severity**, all computed by MongoDB aggregation pipelines.

## 2. Features & functionality

| Area | What it does |
|---|---|
| **Authentication** | Register / log in with JWT. Passwords hashed with bcrypt. Session restored on refresh. Rate-limited auth endpoints. |
| **Report incidents** | Title, description, service, severity, optional assignee. Validation on the client *and* on the server. |
| **Lifecycle state machine** | Only valid transitions are allowed (e.g. you can't jump from `open` to `monitoring`). Invalid ones are rejected with **409** and the list of allowed next steps. Resolving sets `resolvedAt`; re-opening clears it. |
| **Timeline / audit log** | Every creation, status change (with optional note), field edit (e.g. `severity SEV2 → SEV1`) and comment is recorded with author and time. |
| **Search, filter, sort, paginate** | Search by title or service, filter by status / severity / "active only" / "assigned to me", sort by newest, oldest or most severe. Filters live in the URL, so views can be bookmarked and shared. |
| **SLA tracking & breach detection** | Resolution targets per severity (SEV1 1h · SEV2 4h · SEV3 24h · SEV4 72h). Every incident gets `slaTargetMinutes`, `elapsedMinutes` and `slaStatus`: `met` / `breached` once resolved, `within_sla` / `at_risk` (≥ 75% of target used) / `breached` while active. Color-coded SLA badges on the list, detail page and dashboard, plus an **SLA filter** evaluated in MongoDB. |
| **Root cause / post-mortem** | Optional `rootCause` (max 1000 chars) captured in the **Mark resolved** action, editable later, shown as a highlighted *Resolution / Root cause* card and included in the CSV export. |
| **CSV export** | Export the currently filtered and sorted incident list to `incidents.csv` (now incl. `slaStatus` and `rootCause`) with proper CSV quoting and formula-injection protection (`=`, `+`, `-`, `@`). The button shows a loading state while downloading. |
| **Dashboard & analytics** | Active incidents, active SEV1s, **active SLA breaches**, **SLA compliance %**, overall MTTR, MTTR vs SLA target by severity, incidents by status, top 5 noisiest services, 7-day trend. |
| **Drill-down & live refresh** | Every KPI card, severity/status bar and service on the dashboard links to the incident list with matching URL filters (e.g. `?active=true&sla=breached`). Dashboard and list have a manual **Refresh**, a remembered **30s auto-refresh** toggle (paused while the tab is hidden) and an *Updated X ago* indicator. Any filter change resets pagination to page 1; empty filtered results offer **Reset filters**. |
| **1-click demo login** | **Use Demo Account** on the login page fills and signs in with the seeded demo user (hide with `VITE_SHOW_DEMO_LOGIN=false`). |
| **Ownership rules** | Anyone on the team can update an incident; only the **reporter** can delete it (403 otherwise). |
| **Error handling** | One consistent JSON error format, field-level validation messages shown under form inputs, friendly network/timeout messages, automatic logout on an expired token. |
| **Production hardening** | `trust proxy` set for Render's reverse proxy (rate limiting sees real client IPs), `X-Request-Id` correlation id on every request/response/log line and in every error body (no stack traces sent to clients), `/api/health` readiness probe (503 when MongoDB is down), GitHub Actions CI. |

## 3. Technologies used

| Layer | Tech |
|---|---|
| Frontend | **React 19**, React Router 7, Axios, Vite, plain CSS (no UI library) |
| Backend | **Node.js**, **Express 5**, Zod (request validation), JSON Web Tokens, bcryptjs, Helmet, CORS, express-rate-limit, Morgan |
| Database | **MongoDB** with **Mongoose** (schemas, indexes, aggregation pipelines) |
| Testing | Vitest, Supertest, mongodb-memory-server (real MongoDB in memory), React Testing Library |
| Tooling | ESLint, concurrently, **Code0 (CodeZero) VS Code extension** |

## 4. Application architecture

```
opspulse/
├── client/                     React SPA (Vite)
│   └── src/
│       ├── api/                axios instance + interceptors, one function per endpoint
│       ├── context/            AuthContext (logged-in user, login/logout)
│       ├── hooks/useApi.js     loading / error / data for any API call (ignores stale responses)
│       ├── components/         Layout, ProtectedRoute, IncidentForm, Timeline, Badges, BarList...
│       ├── pages/              Dashboard, Incidents, IncidentDetail, NewIncident, Login, Register
│       └── utils/format.js     duration / date helpers (unit tested)
│
└── server/                     REST API (Express)
    ├── src/
    │   ├── app.js              builds the Express app (no listen → testable)
    │   ├── server.js           connects to MongoDB, starts HTTP server, graceful shutdown
    │   ├── config/             env + db connection
    │   ├── constants/          severities, statuses, allowed status transitions
    │   ├── models/             User, Incident (timeline embedded as sub-documents)
    │   ├── validators/         Zod schemas for body / query / params
    │   ├── middleware/         requireAuth, validate, notFound, errorHandler
    │   ├── controllers/        auth, incidents, stats, users
    │   ├── routes/             URL → middleware → controller
    │   └── scripts/            seed data, in-memory demo mode
    └── tests/                  Supertest API tests against an in-memory MongoDB
```

**Request flow (example: resolving an incident)**

```
React (IncidentDetailPage) ──PATCH /api/incidents/:id/status {status:"resolved"}──▶ Vite proxy ──▶ Express
  → helmet / cors / express.json
  → requireAuth        (verify JWT, load user → req.user)
  → validate(...)      (Zod: id is an ObjectId, status is one of the 4 values)
  → changeStatus       (load incident → check STATUS_TRANSITIONS → set resolvedAt → push timeline entry → save)
  → errorHandler       (any thrown error becomes { error: { message, details } } with the right status code)
◀── 200 { data: incident (with populated users) } ── UI swaps in the updated incident
```

**Key design decisions**

- **Timeline is embedded** in the incident document. It is always read together with its incident and never queried on its own, so one read returns everything.
- **Validation happens twice.** Zod at the API edge gives clean 400 errors and typed/coerced input. Mongoose schema rules act as a safety net at the database layer.
- **`createApp()` is separate from `listen()`**, so tests run the real app in-process against an in-memory MongoDB with no ports and no mocks.
- **Stats use aggregation pipelines** that run in parallel (`Promise.all`), so the dashboard is one request and MongoDB does the maths.
- **Indexes** on `{status, severity}`, `service` and `createdAt` match the list filters and the default sort.

### REST API

All responses are `{ "data": ... }` on success or `{ "error": { "message", "details?", "requestId" } }` on failure (except `/api/incidents/export`, which returns `text/csv`). Every response carries an `X-Request-Id` header (a valid incoming one is reused). Incident objects include `slaTargetMinutes`, `elapsedMinutes`, `slaStatus` and `rootCause`.

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/health` | – | Readiness probe: `200 { status: 'ok', db: 'connected', uptimeSeconds }`, or `503` with `db: 'disconnected'` |
| POST | `/api/auth/register` | – | Create account → `{ user, token }` |
| POST | `/api/auth/login` | – | Log in → `{ user, token }` |
| GET | `/api/auth/me` | ✅ | Current user |
| GET | `/api/users` | ✅ | Team members (for assignee dropdown) |
| GET | `/api/incidents` | ✅ | List. Query: `q, status, severity, service, sla, active, assignedToMe, sort, page, limit` (`sla` = `within_sla \| at_risk \| breached \| met`) |
| GET | `/api/incidents/export` | ✅ | Export filtered/sorted incidents as `text/csv` incl. `slaStatus` and `rootCause` (formula-injection safe) |
| POST | `/api/incidents` | ✅ | Create |
| GET | `/api/incidents/:id` | ✅ | Details + timeline |
| PATCH | `/api/incidents/:id` | ✅ | Edit title/description/service/severity/assignee/rootCause |
| PATCH | `/api/incidents/:id/status` | ✅ | Change status `{ status, note?, rootCause? }` (state machine enforced; `rootCause` only with `resolved`) |
| POST | `/api/incidents/:id/notes` | ✅ | Add timeline note `{ message }` |
| DELETE | `/api/incidents/:id` | ✅ | Delete (reporter only) |
| GET | `/api/stats/summary` | ✅ | Dashboard numbers, incl. `sla: { compliancePercent, resolvedTotal, resolvedWithinSla, activeBreaches, activeAtRisk }` |

Status codes used: `200, 201, 204, 400 (validation / bad id / bad JSON), 401, 403, 404, 409 (duplicate email / invalid transition), 429 (rate limit), 500, 503 (health: DB down)`.

## 5. Setup & installation

**Prerequisites:** Node.js 20+ and npm. For MongoDB, use **one** of:
- a free **MongoDB Atlas** cluster (recommended), or
- MongoDB Community Server installed locally, or
- nothing at all: use **demo mode** below, which runs an in-memory MongoDB.

```bash
git clone https://github.com/PRANAY1836/OpsPulse.git
cd OpsPulse
npm run install:all          # installs root, server and client dependencies
```

Create `server/.env` from the example:

```bash
cp server/.env.example server/.env      # Windows PowerShell: Copy-Item server/.env.example server/.env
```

Then set `MONGO_URI` (Atlas connection string or `mongodb://127.0.0.1:27017/opspulse`) and a long random `JWT_SECRET`.

## 6. Running the application

| Command (from repo root) | What it does |
|---|---|
| `npm run dev:demo` | **Zero-setup demo**: in-memory MongoDB + seeded demo data + API + React. Data resets on restart. |
| `npm run seed` | Load demo data into the database in `server/.env` (**wipes users & incidents**). |
| `npm run dev` | API on http://localhost:5000 and React on **http://localhost:5173** (hot reload). |
| `npm test` | All backend + frontend tests. |
| `npm run lint` | ESLint for server and client. |
| `npm run build && npm start` | Production: Express serves the built React app and the API from one port. |

Demo login (after `seed` or in `dev:demo`): **demo@opspulse.dev / Password123!**

> The first `npm test` / `npm run dev:demo` downloads a MongoDB binary for the in-memory server (several hundred MB, one time only).

## 7. Screenshots

| Dashboard | Incident list (filters in the URL) |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.jpg) | ![Incident list](docs/screenshots/incidents-list.jpg) |

| Incident detail: lifecycle + timeline |
|---|
| ![Incident detail](docs/screenshots/incident-detail.jpg) |

## 8. AI development experience (Code0)

I used the **CodeZero (`frigga.code0`) VS Code extension** connected to my local Claude Code CLI (`Sonnet`) across five scoped engineering tasks after indexing the `opspulse` repository. My rule was: Code0 can inspect, plan, and draft changes, but nothing gets merged or kept until I review the diff, run `npm test`, and verify edge cases myself.

**What worked well:**
- **Indexed context & zero-token exploration:** Code0's **Graph** and **Functions** tabs mapped routes, controllers, and models immediately without burning chat tokens, and chat answers cited exact file paths and line numbers.
- **Planned Mode & approval gate:** For the CSV export endpoint, switching to **Planned Mode** let me review the exact file plan and allowed check commands (`npm --prefix server test`, `npm --prefix server run lint`) before granting write access to the repo.
- **Specialist delegation:** When asked to write Vitest tests for CSV export, Code0 automatically dispatched its built-in **Test Writer** specialist agent, reviewed the draft against the implementation, and ran the suite.

**Where I had to intervene or verify carefully:**
- **Branch naming in Planned Mode:** Code0's default new-branch suggestion included my local Windows path (`code0/c-users-prana-...`), so I overrode it to build directly on `main`.
- **Verification of edge cases:** I explicitly checked route registration order (`/export` above `/:id`), Bearer JWT auth on Blob downloads instead of a plain anchor link, and CSV formula-injection neutralization (`=`, `+`, `-`, `@`).
- **Scope discipline:** When refactoring query duplication, Code0 correctly pointed out that `buildListFilter` was already shared and only the `SORTS[sort]` lookup was duplicated, preventing an unnecessary rewrite.

## 9. Specific tasks where I used Code0

| # | Task (category) | What I asked Code0 | How it helped | What I verified myself | Outcome |
|---|---|---|---|---|---|
| 1 | Application understanding | Trace `PATCH /api/incidents/:id/status` transition validation, `resolvedAt` updates, and MTTR aggregation in 5 bullets. | Used the indexed codebase to trace exact lines across `incident.routes.js`, `constants/incident.js`, `incident.controller.js`, and `stats.controller.js` in 8s. | Opened `server/src/constants/incident.js` and `incident.controller.js` to confirm `open` can jump to `resolved`, re-opening moves `resolved → investigating` and clears `resolvedAt`, and MTTR drops re-opened incidents. | Verified full lifecycle and MTTR behavior before adding new features. |
| 2 | API creation + DB integration (`04f198d`) | In **Planned Mode**, add `GET /api/incidents/export` reusing list filters/sort without pagination, populating reporter/assignee names, and escaping CSV quotes and formula characters (`=`, `+`, `-`, `@`). | Generated a reviewable plan with baseline `test` + `lint` checks, then implemented the endpoint and auto-committed cleanly on `main`. | Checked the plan before approving to ensure `/export` was registered above `/:id`, verified auth middleware protection, and ran `npm test`. | Working authenticated CSV export endpoint with formula-injection protection. |
| 3 | Component development (`0971dff`) | Add an "Export CSV" button in `IncidentsPage.jsx` and API helper in `endpoints.js` using current filters and Bearer auth. | Wired the authenticated Blob download helper and button with error feedback in 2 files (`+32 / -3` lines) and verified the Vite client build. | Confirmed it sends the `Authorization` header (rather than a plain `<a href>` link that would 401) and tested downloading filtered rows. | Users can export filtered incident lists to `incidents.csv` from the UI. |
| 4 | Testing (`b865db9`) | Add 4 focused Vitest tests in `server/tests/incidents.test.js` covering export auth (401), active filters, comma/quote escaping, and `=` formula neutralization. | Delegated drafting to Code0's **Test Writer** specialist, checked assertions against the export controller, and noted that `+`, `-`, `@` are also covered in code. | Ran full `npm test` suite and confirmed backend tests increased from 38 to 42 with 0 failures. | 42/42 backend tests and 16/16 frontend tests passing. |
| 5 | Refactoring (`f9cc921`) | Unify duplicated MongoDB filter and sort logic between `listIncidents` and `exportIncidents` in `incident.controller.js`. | Identified that `buildListFilter` was already shared and cleanly combined filter + `SORTS[sort]` into a single `buildListQuery` helper (`+8 / -7` lines). | Inspected the diff and ran `npm test` + lint to confirm zero regressions. | Single source of truth for list and CSV export queries. |

<details open>
<summary><strong>View the exact 5 prompts given to CodeZero (Code0)</strong></summary>

1. **Task 1 — Application understanding (`Graph` + `Functions` + `Chat` / Auto mode)**
   > *"In 5 bullets, trace how `PATCH /api/incidents/:id/status` in `server/src/controllers/incident.controller.js` validates transitions using `server/src/constants/incident.js`, updates `resolvedAt`, and feeds MTTR in `server/src/controllers/stats.controller.js`."*

2. **Task 2 — API creation + DB integration (`Planned Mode` + `Tasks` approval gate · commit `04f198d`)**
   > *"Add `GET /api/incidents/export` in `server/src/routes/incident.routes.js` (registered BEFORE `/:id`) and `server/src/controllers/incident.controller.js`. Reuse the same MongoDB query filters and sort as `GET /api/incidents` without pagination, populate reporter/assignee names, and return `text/csv` (`Content-Disposition: attachment; filename="incidents.csv"`). Columns: `id,title,service,severity,status,reporter,assignee,createdAt,resolvedAt`. Escape commas, quotes, newlines, and prefix cells starting with `=`, `+`, `-`, `@` with `'` to prevent CSV formula injection. Keep edits minimal."*

3. **Task 3 — Component development (`Chat` / Auto mode · commit `0971dff`)**
   > *"In `client/src/api/endpoints.js` and `client/src/pages/IncidentsPage.jsx`, add an 'Export CSV' button that calls `GET /api/incidents/export` with the current active filters (including the Bearer auth header) and triggers a browser download of `incidents.csv`. Show a brief error if the export fails. Keep edits minimal."*

4. **Task 4 — Testing (`Chat` → CodeZero `Test Writer` specialist · commit `b865db9`)**
   > *"In `server/tests/incidents.test.js`, add 4 focused Vitest tests for `GET /api/incidents/export`: (1) rejects unauthenticated requests with 401, (2) respects active severity/service filters, (3) properly quotes titles containing commas and double quotes, (4) neutralizes formula-injection values starting with `=`. Keep edits minimal."*

5. **Task 5 — Refactoring (`Chat` / Auto mode · commit `f9cc921`)**
   > *"In `server/src/controllers/incident.controller.js`, extract the duplicated MongoDB filter and sort builder shared by the list and CSV export handlers into a single helper function so filter behavior cannot drift. Keep edits minimal."*

<p><img src="docs/screenshots/code0-workflow.png" alt="CodeZero Planned Mode and Tasks" width="100%" /></p>

</details>


## Testing

- **Backend: 74 API tests** (Vitest + Supertest + in-memory MongoDB) covering auth (hashing, duplicate email, bad tokens, deleted user), validation errors, malformed JSON, pagination, filters, regex-safe search, the status state machine (valid, invalid and same-status transitions, re-open), notes, edits that create audit entries, reporter-only delete, filtered CSV export (auth, filters, quoting, formula-injection escaping), stats/MTTR maths, **SLA status boundaries, the SLA filter and SLA compliance %**, **root-cause persistence, validation and CSV export**, the **health readiness probe (200/503)** and **`X-Request-Id` propagation**.
- **Frontend: 49 tests** (Vitest + React Testing Library) for the duration/date helpers, the incident form, **SLA badges and formatting helpers**, **filter/pagination reset logic**, **refresh controls and 30s auto-refresh**, and the **"Use Demo Account" login button**.
- **Manual end-to-end checks** of every workflow in the browser.

Details, plus bugs found and fixed: [docs/TESTING.md](docs/TESTING.md).

**Continuous integration:** [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every push and pull request to `main` (Node 22, npm cache, cached in-memory MongoDB binary): server lint → client lint → `npm test` → `npm run build`.

**How SLA tracking works:** the rules live in one place (`server/src/utils/sla.js`). `computeSla()` adds the SLA fields to each API response, and the same rules are expressed as MongoDB `$expr` conditions so the `?sla=` filter and the dashboard's compliance % / breach counts are computed in the database and always agree with the badges. SLA time is measured from when an incident was reported; seeded demo incidents are dated relative to when `npm run seed` ran, so their SLA states age over time.

## Known limitations

- **Single team, no roles.** Every logged-in user sees all incidents; only "reporter can delete" is enforced. Multi-team workspaces and admin roles would be the next step.
- **JWT is stored in `localStorage`.** That is simple, but readable by any XSS. An httpOnly cookie plus CSRF protection would be safer in production.
- **No real-time updates.** Other users' changes appear on refresh. WebSockets / SSE would fix this.
- **MTTR is measured from when an incident was *reported*,** not when the problem started (there is no "detected at" field).
- **The 7-day trend uses UTC days,** so near midnight it can differ from local time.
- Status/severity constants are duplicated in `client/` and `server/` (small, but they must be kept in sync).
- Rate limiting is in-memory (per process). It would need a shared store (e.g. Redis) when running multiple instances.

## License

MIT
