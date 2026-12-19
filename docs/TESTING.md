# Testing & Debugging

## How to run

```bash
npm test                    # everything (from repo root)
npm test --prefix server    # API tests only
npm test --prefix client    # React tests only
```

The API tests start a **real MongoDB in memory** (`mongodb-memory-server`). Each test file gets a fresh database, and every test starts with empty collections, so tests never depend on each other or on your local data.

## Automated coverage

### Backend (`server/tests`): 74 tests

| Area | Cases |
|---|---|
| Register | success, email normalised (trim + lowercase), password stored as bcrypt hash and never returned, duplicate email → 409, field-level validation errors → 400 |
| Login | success, wrong password and unknown email return the **same** 401 message (no account enumeration) |
| Auth middleware | missing token, malformed token, wrong scheme, token for a deleted user → 401 |
| Create incident | defaults (`open`, `resolvedAt: null`), service normalised, "created" timeline entry, assignee populated, unknown assignee → 400, invalid fields → 400, malformed JSON → 400 |
| List incidents | pagination meta, no timeline in list payload, filter by severity / service / search text / "assigned to me", sort by severity, regex characters searched literally, invalid query values → 400 |
| Get incident | populated timeline authors, malformed id → 400, unknown id → 404 |
| Update incident | only changed fields logged (`severity SEV2 → SEV1`), no-op update adds nothing, unassign with `null`, empty body → 400 |
| Status machine | full lifecycle recorded in order, skipping a step → 409 with allowed list, same status → 400, re-open clears `resolvedAt` |
| Notes | trimmed, attributed to current user, empty → 400 |
| Delete | non-reporter → 403 (and nothing deleted), reporter → 204, deleted again → 404 |
| Stats | empty DB returns zeros/nulls, counts by status & severity, MTTR maths (1h + 3h → 120 min), top services, 7-day trend total |
| CSV export | unauthenticated → 401, honours the severity and service filters, quotes commas and double quotes, neutralises cells starting with `=` |
| SLA | `computeSla` boundaries (75% of target → at risk, exactly on target → still at risk, 1 min over → breached; resolved on target → met), resolved incidents judged by time-to-resolve rather than by "now", SLA fields on list and detail, `?sla=` filter evaluated in MongoDB with the same rules as the badges, unknown value → 400, compliance % and active breach / at-risk counts in stats, rounding to one decimal, `null` (not 0% or NaN) when nothing is resolved |
| Root cause | saved (trimmed) when resolving and returned on the detail endpoint, defaults to `''`, sent with any other status → 400, over 1000 chars → 400, later edit via `PATCH /:id` logged as `Updated root cause`, exported as a CSV column with quoting and formula-injection escaping |
| Ops | `/api/health` → 200 `{ status, db, uptimeSeconds }` with `Cache-Control: no-store`, 503 when MongoDB is disconnected; `X-Request-Id` generated (UUID, unique per request), valid incoming id reused, oversized or unsafe id replaced, same `requestId` in 400/401/404 bodies with no stack trace; `trust proxy` = one hop; CORS exposes `X-Request-Id` |
| Misc | `/api/health`, JSON 404 for unknown routes (with `requestId`), `/api/users` hides passwords |

### Frontend (`client/src/**/*.test.*`): 49 tests

- `formatDuration`, `formatMinutes`, `timeAgo`, `incidentDuration`, `formatUpdatedAgo` edge cases
- `IncidentForm`: blocks invalid submit and shows messages, sends cleaned values (trimmed, lowercase service, assignee id), shows server field errors under the right input
- SLA helpers: `describeSla` label, colour and detail text for within SLA, at risk, breached, met and missed; `formatPercent`
- Filters: any filter, search or sort change resets to page 1, empty values are removed, params are never mutated, sort and page don't count as active filters (this drives the **Reset filters** button)
- `SlaBadge` for all four SLA states (and nothing without SLA data), `RefreshControls` (*Updated X ago*, disabled while refreshing), `useAutoRefresh` (refreshes every 30 s, remembers when switched off)
- `LoginPage`: **Use Demo Account** fills the form and signs in with the seeded credentials in one click; a failed demo login shows the server error and stays on the page; a normal empty submit is still validated without calling the API

## Manual end-to-end checklist

| # | Workflow | Expected | Result |
|---|---|---|---|
| 1 | Log in with demo user | Redirect to dashboard | ✅ |
| 2 | Dashboard numbers vs seed data | MTTR SEV2 = (5h + 3h)/2 = 4h, overall = 68.5h/6 = 11h 25m | ✅ |
| 3 | Submit empty "Report incident" form | Inline errors, no request sent | ✅ |
| 4 | Create incident with service `Cache-Layer` | Saved as `cache-layer`, redirected to detail page | ✅ |
| 5 | Start investigating with a note | Status + timeline entry with note | ✅ |
| 6 | Add timeline note | Appears at top of timeline | ✅ |
| 7 | Edit severity SEV2 → SEV1 | Timeline shows `Updated severity SEV2 → SEV1` | ✅ |
| 8 | Mark resolved | "Re-open" is the only action left; "Time to resolve" shown | ✅ |
| 9 | Open `/incidents?severity=SEV3&active=true` | Filters pre-selected from URL, 2 results | ✅ |
| 10 | Type "payment" in search | URL updates to `?q=payment` after debounce, 3 results | ✅ |
| 11 | Refresh any page while logged in | Session restored via `/api/auth/me` | ✅ |

## Bugs found & fixed during development

1. **Vague error when the API is down.** While the API was still starting, logging in showed *"Something went wrong"* (see `screenshots/login-error-before-fix.jpg`). Cause: the Vite dev proxy answered with a 5xx itself, so axios saw a response with no API error body. Fix: `getErrorMessage()` now maps a 5xx without our JSON body to *"The server is unavailable right now"*.
2. **In-memory MongoDB re-downloaded (~650 MB) depending on the folder npm was run from.** `mongodb-memory-server` picks its cache folder from the directory npm was *started in*, so running from the repo root missed the cache in `server/node_modules/.cache`. Fix: one helper, `server/src/config/memoryServer.js`, pins the download folder and is shared by tests and demo mode.
3. **Deprecation warning from express-rate-limit** (default export deprecated). Switched to the named `rateLimit` import.
4. **`PORT` from the environment overrides the API port.** When the parent process already sets `PORT` (some IDE/preview tools do), the API can collide with the React dev server on 5173. This is documented. Run with `PORT=5000` or unset it.

## Design choices that prevent bugs

- Zod v4 applies `.default()` even inside optional fields. If the update schema reused the create schema's defaults, a `PATCH` that only changes severity would silently reset the description to `""`. So the description has no default in Zod; Mongoose applies it on create only.
- Express 5 makes `req.query` read-only, so validated values go to `req.valid` instead of overwriting `req.query`.
- Search input is regex-escaped (`escapeRegex`) so `.*` cannot match everything or cause expensive patterns.
- `useApi` ignores responses from out-of-date requests, so fast filter changes can't show stale results.
