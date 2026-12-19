# Testing & Debugging

## How to run

```bash
npm test                    # everything (from repo root)
npm test --prefix server    # API tests only
npm test --prefix client    # React tests only
```

The API tests start a **real MongoDB in memory** (`mongodb-memory-server`). Each test file gets a fresh database, and every test starts with empty collections, so tests never depend on each other or on your local data.

## Automated coverage

### Backend (`server/tests`): 38 tests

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
| Misc | `/api/health`, JSON 404 for unknown routes, `/api/users` hides passwords |

### Frontend (`client/src/**/*.test.*`): 16 tests

- `formatDuration`, `formatMinutes`, `timeAgo`, `incidentDuration` edge cases
- `IncidentForm`: blocks invalid submit and shows messages, sends cleaned values (trimmed, lowercase service, assignee id), shows server field errors under the right input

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
