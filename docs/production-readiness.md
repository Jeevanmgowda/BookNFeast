# BookNFeast production-readiness review

Date: 2026-12-27. Scope: the whole repository on branch `claude/charming-pasteur-6n2sia` (main at `27bce30` plus the receipt-printing fix), the live site's response headers, and the Vercel project's environment variable *targets* (names and environments only; no values were read), and the Neon integration's deployment settings. This builds on [security-audit.md](security-audit.md) (2026-12-20), whose six fixes are still in place.

This review does not prove the application is secure or production-ready. What was verified, and how, is listed in section 5; what was not is in section 8.

## 1. Architecture as found

- Express 4 API (`backend/server.js`) and two static sites (guest `frontend/index.html`, staff `frontend/admin/index.html`) in plain JavaScript, no framework or bundler. Deployed on Vercel (one serverless function plus static files) from `main`; `render.yaml` describes an alternative Render deployment.
- PostgreSQL on Neon. Each collection is a JSONB document table in schema `booknfeast_live`, behind a small document-style query layer (`backend/db.js`) with parameterised SQL.
- Sessions: random 32-byte tokens, stored hashed, in an `HttpOnly; SameSite=Strict; Secure` cookie for 8 hours. CSRF: the `X-BNF: 1` header on every API call plus the SameSite cookie. Roles (guest, desk, service, manager) are checked on the server.
- Every change goes through preview → confirm, with claims rows and a unique index so a room-night or table-hour can be sold once.

## 2. Findings

Severity is for this application and its data (guest names, phone numbers, bookings, bills; no payments).

| # | Finding | Severity | Status |
|---|---|---|---|
| P1 | **Preview database isolation was not verifiable.** Vercel lists one `DATABASE_URL` for Preview and Production, so it looked as if previews used the production database. The Neon integration's preview branching injects each preview's own branch credentials at deploy time instead, and they never appear in Vercel's settings. Nothing in the app could show which database a deployment used. | High (as first assessed) | **Resolved: verified separate.** `/api/ready` now reports a one-way fingerprint of the connected Neon branch. On 2026-12-27 production reported `771f711732` and the preview of `claude/charming-pasteur-6n2sia` reported `27ed819d54`, both from the Neon timeline id: different branches. |
| P2 | **Lookups by key did full table scans.** The query layer passed field names as SQL parameters (`doc->>$1`) and used JSONB containment for equality, so no expression index could be used: every signed-in request's session check scanned the whole `sessions` table (0.66 ms at 5,000 rows and growing; 0.02 ms by index). Same for users, login attempts and date ranges. A slow-growing denial-of-service and latency problem. | Medium | Fixed |
| P3 | **No second factor** for manager and staff accounts, which can see every guest's details and change prices, staff and bookings. | Medium | Fixed (opt-in two-step sign-in) |
| P4 | **No usable monitoring.** Errors were plain `console.error` lines with no request ID; browser errors were invisible; `/api/ready` required the custom header, so uptime monitors could not call it; deliberate refusals and real failures looked the same. | Medium | Fixed |
| P5 | **`state()` ran up to 11 database queries one after another** on every dashboard load and refresh. | Medium | Fixed |
| P6 | **Static files were never cached**: every CSS, JS and image file was served with `max-age=0, must-revalidate`, so every visit re-checked every file. | Low | Fixed |
| P7 | **The staff page loaded Chart.js (220 KB) and 7 stylesheets for every role**, though only the manager dashboard draws charts. | Low | Fixed |
| P8 | **No settings validation**: a malformed `DATABASE_URL` or key failed late, with confusing errors. | Low | Fixed |
| P9 | **Accessibility**: status badges at 3.73:1 contrast (WCAG AA needs 4.5:1), on Bookings and Orders; the Show password button below the minimum touch target; every toast styled as success, errors not announced to screen readers. | Low | Fixed |
| P10 | **Tests not enforced**: the 102-check feature suite was outside CI and had 4 failures (all wrong expectations, not app bugs); browser tests and `npm audit` were not in CI. | Low | Fixed |
| P11 | **No HSTS outside Vercel** (Render deployment in `render.yaml`). | Low | Fixed |
| P12 | No retry for transient database failures (Neon waking from scale-to-zero, dropped connections). | Low | Fixed |
| P13 | Dead CSS (`.guest-banner`) pointing at a deleted image. | Info | Fixed |

Checked and not applicable or already sound: SQL injection (parameterised; field names now also allow-listed by pattern), XSS (`esc()` on all record fields, CSP `script-src 'self'`), CSRF (header + SameSite=Strict), CORS (no CORS headers, so other origins cannot read responses), SSRF (one fixed outbound URL, Groq), broken access control (server-side role checks; tests assert 403s), dependency vulnerabilities (`npm audit`: 0), secrets in the repository (none; `.env` ignored). **Webhooks**: the application receives none, so signature verification and replay protection for webhooks do not apply. **Row-level security**: not enabled; see section 8.

## 3. Roadmap followed

1. Security: two-step sign-in, settings validation, HSTS, kill switches (P3, P8, P11).
2. Monitoring: structured logs, request IDs, browser error reports, public readiness check (P4).
3. Performance: index-friendly queries and new indexes, parallel reads, versioned assets with long caching, one staff stylesheet, Chart.js on demand (P2, P5, P6, P7).
4. Reliability: safe retries on the server and in the browser, pool settings, backup and restore procedures (P12).
5. UI/UX: typed toasts, undo for deletes, busy buttons, no-match states, contrast and touch-target fixes (P9).
6. Tests and CI: unit tests, feature suite fixed and added, browser tests and audit in CI, documentation (P10).

Each phase was tested before the next began; each is a separate commit on the branch.

## 4. What changed

| Area | Files | Change |
|---|---|---|
| Two-step sign-in | `backend/totp.js` (new), `server.js`, `operations.js`, `frontend/js/common.js` | TOTP (RFC 6238) on `node:crypto`. Secrets encrypted with AES-256-GCM under `BNF_TOTP_KEY`; not offered without it. Codes work once (last step stored, conditional update against races); 8 recovery codes stored as SHA-256 hashes; wrong codes count toward the existing lockout, which now clears only after both steps pass. A manager password reset turns it off (lost phone). Settings card, setup dialog with key and `otpauth://` link, recovery-code dialog, code step at sign-in. |
| Settings | `backend/config.js` (new) | Startup validation: malformed values stop the API with 503 and a log line naming the variable (never the value); missing recommended settings are warnings. |
| Feature flags | `config.js`, `server.js`, `actions.js`, `insights.js` | `BNF_FLAGS` kill switches `signup`, `assistant-cloud`, `guest-ordering`, enforced on the server and shown in `/api/public` and `/api/capabilities`. |
| Monitoring | `backend/logger.js` (new), `server.js`, `common.js` | JSON logs with recursive masking of secrets and personal fields; request ID on every API call (`X-Request-Id`, and in 5xx replies); one access line per request; `/api/client-error` collects uncaught browser errors (capped); `/api/ready` public with database and schema status; only real failures logged as `unhandled`; graceful shutdown outside Vercel. |
| Database | `backend/db.js` | Field names as validated SQL literals plus an index-friendly text equality next to the exact containment check (same results); 9 new lookup indexes (`IF NOT EXISTS`, additive); one retry for connections never made, or for reads cut off midway, never inside transactions; idle timeout. |
| API speed | `operations.js`, `server.js` | `state()` and `/api/public` read in parallel. |
| Assets | `backend/build-ui.js`, `vercel.json`, `server.js`, both HTML pages | Content-hash versions (`?v=`) on every local CSS and JS address; `/css` and `/js` cached for a year (immutable), `/assets` for a week, pages revalidated. Combined `admin.css`. Staff fonts no longer block rendering. |
| Charts | `frontend/js/dashboard.js` | Chart.js loads only when the manager dashboard draws; built-in bars as fallback. |
| UI | `common.js`, `platform.css`, `style.css` | Toast types (success, error, warning, info) with colour, icon and screen-reader urgency; undo for deleting rooms, tables and dishes (`POST /api/catalog/restore`, 10 minutes, same id, only the person who deleted it); busy buttons (`aria-busy`, spinner after 300 ms); "no records match" when a filter hides everything; badge contrast; touch target; browser GET retry and offline messages. |
| Tests and CI | `backend/test-unit.js` (new), `test.js`, `test-features.js`, `browser-test.js`, `.github/workflows/test.yml`, `package.json` | See section 5. |
| Docs | `docs/api.md`, `docs/operations-runbook.md`, `README.md`, `backend/.env.example`, this file | New endpoints, logs, backups, rollback, environment variables, two-step recovery. |

The receipt-printing fix (`16feaeb`) is also on this branch.

## 5. Verification

### Tests (all passing on the final commit)

| Suite | Command | Result |
|---|---|---|
| Unit (pure logic) | `npm run test:unit` | 11/11 |
| Integration (throwaway Postgres) | `node backend/test.js` | 7/7 groups |
| Feature checks | `npm run test:features` | 102/102 |
| Browser (Chromium; CI uses Chrome) | `npm run test:browser` | setup + 8 groups |
| Dependency audit | `npm run audit` | 0 vulnerabilities |

New coverage includes:
- **Two-step sign-in:** setup, encrypted storage, replay refusal, clock drift, recovery codes used once, lockout after wrong codes, manager reset, turning it off, and the server without a key.
- **Feature flags; health and readiness without a header.**
- **Browser error reports and their cap.**
- **Log redaction; settings validation.**
- **Asset versions:** every versioned address resolves with the right cache header.
- **Database retry:** a dropped read is retried, a dropped write is not.
- **Undo:** restore works once, only for the person who deleted, and never over a newer record.
- **Printing:** a receipt prints every line and nothing else.

The two-step flow, undo, printing and the on-demand charts were also run by hand in a real browser.

### Accessibility

- **axe-core 4, WCAG 2.1 A/AA plus best practices:** 14 page views (guest home; sign-in; the manager dashboard, bookings, orders, settings and rooms; desktop and phone width). After the badge fix, no violations remain.
- **Contrast across themes:** a contrast-only rescan of every theme in light and dark mode (8 × 2) on 6 pages, 96 scans, found no failures.
- **Lighthouse on the staff page:** accessibility went from 95 to 100.

Automated scans do not replace testing with a screen reader and keyboard by a person.

### Performance

These are measured locally. A TCP proxy added 5 ms each way between the app and Postgres, to stand in for network distance. The data was the sample property (606 bookings, 577 orders, 3,000 extra sessions). Each figure is the median of 25 calls, with p95 in brackets:

| Request | Before (main) | After |
|---|---|---|
| `GET /api/state` (manager dashboard) | 218 ms (261) | 77 ms (92) |
| `GET /api/session` (every guest page load when signed in) | 220 ms (265) | 84 ms (91) |
| `GET /api/public` (guest home) | 68 ms (68) | 13 ms (55) |

| Query (EXPLAIN ANALYZE, 5,000 sessions) | Before | After |
|---|---|---|
| Session lookup | Seq Scan, 0.66 ms | Index Scan, 0.09 ms |
| Guest's bookings | Seq Scan | Index Scan (`bookings_owner_i`) |
| Orders in the 90-day window | Seq Scan | Index Scan (`orders_createdAt_i`) |

| Staff page, first load (gzip) | Before | After |
|---|---|---|
| Desk or restaurant staff | 118.7 KB, 14 requests | 46.6 KB, 7 requests |
| Manager | 118.7 KB, 14 requests | 120 KB, 8 requests (Chart.js after the page draws) |
| Repeat visit | 14 revalidation requests | 0 (cached until a file changes) |

Production numbers will differ with Neon's region and cold starts. The live site scored 100 for mobile Lighthouse performance before this work. Re-measure it after deploying.

### Update, 29 December 2026: distance to the database

Render's logs showed `/api/public` at 231 ms on an open database connection but about 1,600 ms on a new one, and the pool closed connections after 10 idle seconds. Each database round trip costs about 230 ms, so the server and the database are far apart. The app now keeps connections open, reads related lists in one round trip (`db.batch`), saves a booking's new rows together (`db.insertAll`) and keeps the public lists in memory until a room or dish changes.

Measured locally through a proxy that adds 115 ms each way (single calls):

| Request | Before | After |
|---|---|---|
| `GET /api/public`, after 12 idle seconds | 705 ms | 3 ms |
| `GET /api/session`, signed out | 241 ms | 3 ms |
| `GET /api/state`, after 12 idle seconds | 1,647 ms | 251 ms |
| `GET /api/session`, signed in | 940 ms | 249 ms |
| `POST /api/login` | 2,183 ms | 1,418 ms |
| `POST /api/options` | 934 ms | 703 ms |
| `POST /api/preview` | 1,165 ms | 932 ms |
| `POST /api/confirm` | 3,248 ms | 2,323 ms |

What remains is distance. Putting the database and the server in the same region would cut every remaining round trip to a few milliseconds.

## 6. Environment variables

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | yes | `postgres://` or `postgresql://`. On Vercel use Neon's pooled (`-pooler`) host with `sslmode=require`. **Separate values for Production and Preview.** |
| `BNF_ADMIN_PASSWORD` | once | First manager's password, 12+ characters; only used when no manager exists. Remove afterwards. |
| `BNF_TOTP_KEY` | recommended | 32 bytes as 64 hex characters (`openssl rand -hex 32`). Encrypts two-step secrets. Keep it stable and secret: changing it locks out existing two-step setups. |
| `GROQ_API_KEY` | no | Enables cloud classification for the assistant. |
| `GROQ_MODEL` | no | Default `openai/gpt-oss-20b`. |
| `BNF_FLAGS` | no | `signup=off`, `assistant-cloud=off`, `guest-ordering=off`, comma-separated. All on by default. |
| `LOG_LEVEL` | no | `error`, `warn`, `info` (default), `debug`. |
| `NODE_ENV` | outside Vercel | `production` for secure cookies and HSTS. |
| `PORT` | no | Default 3000. |
| `VERCEL`, `VERCEL_ENV` | set by Vercel | Used for production detection and the `stage` field in logs. |

## 7. Production deployment checklist

1. **Preview database (P1): done.** Preview branching is on (Vercel → Storage → the Neon database → Projects → BookNFeast: Preview under *Create database branch for deployment*). To re-check, compare `branch.id` from production's `/api/ready` with a preview's (runbook 9.3); they must differ, with `source: "neon-timeline"`.
2. **Set `BNF_TOTP_KEY`** for Production (and a different one for Preview), then redeploy.
3. **Check settings warnings:** `/api/health` returns `ok: true`, and the logs show no `config` errors. Fix any warnings, such as a non-pooled address or a missing `sslmode`.
4. **Protect main.** In GitHub, open Settings, then Branches, and add a rule for `main` that requires the `test` check. Vercel deploys main on every push, so this is what stops an untested change.
5. **Merge and watch the first CI run.** The Chrome browser job is new in CI. If it fails for environment reasons (not test failures), fix it before relying on it.
6. **After the production deploy:**
   - `/api/ready` reports `ready: true`, `database: "up"`.
   - Sign in as the manager and turn on two-step sign-in.
   - Ask each staff member to do the same.
7. **Monitoring:**
   - Point an uptime monitor at `https://booknfeast-9s17.onrender.com/api/ready`.
   - In Vercel Logs, save a filter for `"level":"error"`.
8. **Backups:**
   - Confirm the Neon project's history retention.
   - Take and test-restore a `pg_dump` (runbook 8.2 and 8.3).
9. **Remove `BNF_ADMIN_PASSWORD`** from Production if it is still set.
10. **Rollback plan:** Vercel Instant Rollback to the previous production deployment (runbook 9.2). Database changes in this release are additive indexes only, so an older deployment runs against the same schema.

## 8. Limitations and recommendations

- **Preview branches are copies of production data** (copy-on-write from the default branch), so they hold real guest names and phone numbers. Treat preview URLs as private: they are behind Vercel Authentication. Preview branches are deleted only when Vercel removes their deployments (6 months by default); see Neon's preview-branch cleanup guide to shorten that. Each preview branch also uses its own compute, which counts toward Neon's free-plan limit of concurrently active computes. The earlier "Resource provisioning failed" preview error was most likely a branch-creation failure of this kind.
- **Two-step sign-in is opt-in.** Enforcing it for managers is a one-line change once everyone has set it up; enforcing it earlier would lock out the current admin.
- **No third-party error tracker** (such as Sentry). Errors from the server and browsers go to Vercel's logs, which are searchable but don't group or alert on their own. Adding Sentry would mean an external account and possibly a paid plan, so it needs your approval. Vercel log drains are another option.
- **Row-level security is not enabled.** The app connects with one database role and enforces access in the API, which tests cover. RLS would need a role or session variable per request, a breaking architectural change for a small benefit here. The more useful database step is to make sure the app's Neon role cannot drop or alter tables. That role's privileges were not reviewed.
- **The rate limits are only for sign-in, sign-up, assistant, two-step and error reports.** There is no general per-address limit on other API calls: they need a valid session, and request bodies are capped at 24 KB. Vercel's firewall can add one without code.
- **No load test, penetration test, or manual screen-reader test was performed.** The numbers above come from one machine with simulated database latency.
- **The manager's state payload is large** (about 295 KB uncompressed, compressed by Vercel in transit) because it includes 90 days of orders. Trimming or paging it is the next performance step if dashboards feel slow.
- **There's no service worker or offline mode.** The browser retries reads once and shows a clear message when offline.
- **CI's Chrome browser job hasn't run on GitHub yet.** It passed locally on Chromium.
