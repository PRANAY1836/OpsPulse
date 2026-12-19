# OpsPulse — Incident Tracking & MTTR Dashboard

> A full-stack **MERN** application that helps small DevOps / engineering teams **report, track and resolve production incidents** and measure how fast they recover (**MTTR – Mean Time To Resolve**).

![Dashboard](docs/screenshots/dashboard.jpg)

---

## 1. Project name & description

**OpsPulse** solves a practical problem: in small teams, incidents ("checkout is down", "DB CPU at 95%") get reported in chat, and then they get lost. Nobody knows who owns an incident, what has already been tried, or whether things are getting better or worse over time.

OpsPulse gives the team one place to:

- **report** an incident with a severity (SEV1–SEV4), the affected service and an owner,
- move it through a **clear lifecycle** (`open → investigating → monitoring → resolved`) with an **audit timeline** of every change and note,
- see a **dashboard** with active incidents, the noisiest services, a 7-day trend and **MTTR per severity**, all computed by MongoDB aggregation pipelines.

## 2. Features & functionality

| Area | What it does |
|---|---|
| **Authentication** | Register / log in with JWT. Passwords hashed with bcrypt. Session restored on refresh. Rate-limited auth endpoints. |
| **Report incidents** | Title, description, service, severity, optional assignee. Validation on the client *and* on the server. |
| **Lifecycle state machine** | Only valid transitions are allowed (e.g. you can't jump from `open` to `monitoring`). Invalid ones are rejected with **409** and the list of allowed next steps. Resolving sets `resolvedAt`; re-opening clears it. |
| **Timeline / audit log** | Every creation, status change (with optional note), field edit (e.g. `severity SEV2 → SEV1`) and comment is recorded with author and time. |
| **Search, filter, sort, paginate** | Search by title or service, filter by status / severity / "active only" / "assigned to me", sort by newest, oldest or most severe. Filters live in the URL, so views can be bookmarked and shared. |
| **Dashboard & analytics** | Active incidents, active SEV1s, overall MTTR, MTTR by severity, incidents by status, top 5 noisiest services, 7-day trend. |
| **Ownership rules** | Anyone on the team can update an incident; only the **reporter** can delete it (403 otherwise). |
| **Error handling** | One consistent JSON error format, field-level validation messages shown under form inputs, friendly network/timeout messages, automatic logout on an expired token. |

## 3. Technologies used

| Layer | Tech |
|---|---|
| Frontend | **React 19**, React Router 7, Axios, Vite, plain CSS (no UI library) |
| Backend | **Node.js**, **Express 5**, Zod (request validation), JSON Web Tokens, bcryptjs, Helmet, CORS, express-rate-limit, Morgan |
| Database | **MongoDB** with **Mongoose** (schemas, indexes, aggregation pipelines) |
| Testing | Vitest, Supertest, mongodb-memory-server (real MongoDB in memory), React Testing Library |
| Tooling | ESLint, concurrently, **Code0 VS Code extension** (AI pair programmer) |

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

All responses are `{ "data": ... }` on success or `{ "error": { "message", "details?" } }` on failure.

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/api/health` | – | API + DB status |
| POST | `/api/auth/register` | – | Create account → `{ user, token }` |
| POST | `/api/auth/login` | – | Log in → `{ user, token }` |
| GET | `/api/auth/me` | ✅ | Current user |
| GET | `/api/users` | ✅ | Team members (for assignee dropdown) |
| GET | `/api/incidents` | ✅ | List. Query: `q, status, severity, service, active, assignedToMe, sort, page, limit` |
| POST | `/api/incidents` | ✅ | Create |
| GET | `/api/incidents/:id` | ✅ | Details + timeline |
| PATCH | `/api/incidents/:id` | ✅ | Edit title/description/service/severity/assignee |
| PATCH | `/api/incidents/:id/status` | ✅ | Change status `{ status, note? }` (state machine enforced) |
| POST | `/api/incidents/:id/notes` | ✅ | Add timeline note `{ message }` |
| DELETE | `/api/incidents/:id` | ✅ | Delete (reporter only) |
| GET | `/api/stats/summary` | ✅ | Dashboard numbers |

Status codes used: `200, 201, 204, 400 (validation / bad id / bad JSON), 401, 403, 404, 409 (duplicate email / invalid transition), 429 (rate limit), 500`.

## 5. Setup & installation

**Prerequisites:** Node.js 20+ and npm. For MongoDB, use **one** of:
- a free **MongoDB Atlas** cluster (recommended), or
- MongoDB Community Server installed locally, or
- nothing at all: use **demo mode** below, which runs an in-memory MongoDB.

```bash
git clone https://github.com/<your-username>/opspulse.git
cd opspulse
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
| ![Dashboard](docs/screenshots/dashboard.jpg) | ![Incidents](docs/screenshots/incidents-list.jpg) |

| Incident detail: lifecycle + timeline |
|---|
| ![Incident detail](docs/screenshots/incident-detail.jpg) |

<!-- Optional: add a short demo video/GIF link here, e.g. a Loom recording -->

## 8. AI development experience: Code0

<!--
  ✍️ FILL THIS IN YOURSELF, honestly, after doing the Code0 tasks.
  Reviewers will check it against your commits and may ask you about it.
  Delete this comment when done.
-->

I used the **Code0 VS Code extension** as an AI pair programmer throughout development. My rule was: Code0 can propose code and explanations, but nothing gets committed until I have read it, run it and checked it against the tests or the running app.

**What worked well:** _…your own words…_

**Where I had to correct it:** _…your own words…_

## 9. Specific tasks where I used Code0

| # | Task (category) | What I asked Code0 | How it helped | What I verified myself | Outcome |
|---|---|---|---|---|---|
| 1 | _e.g. Application understanding_ | | | | |
| 2 | _e.g. API creation + DB_ | | | | |
| 3 | _e.g. Component development_ | | | | |
| 4 | _e.g. Testing_ | | | | |
| 5 | _e.g. Debugging / refactoring_ | | | | |

## Testing

- **Backend: 38 API tests** (Vitest + Supertest + in-memory MongoDB) covering auth (hashing, duplicate email, bad tokens, deleted user), validation errors, malformed JSON, pagination, filters, regex-safe search, the status state machine (valid, invalid and same-status transitions, re-open), notes, edits that create audit entries, reporter-only delete, and stats/MTTR maths.
- **Frontend: 16 tests** (Vitest + React Testing Library) for the duration/date helpers and the incident form (client validation, cleaned submit payload, showing server field errors).
- **Manual end-to-end checks** of every workflow in the browser.

Details, plus bugs found and fixed: [docs/TESTING.md](docs/TESTING.md).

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
