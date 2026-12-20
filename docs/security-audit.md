# BookNFeast security audit

Date: 2026-12-20. Scope: everything on branch `feat/seo-readme` (main plus open PRs #16, #17, #18), the live site's response headers, git history and dependencies. Read-only: no code was changed and nothing was tested against production beyond plain GET requests for headers.

## Architecture and trust boundaries

- **Browser → Express API (`/api`)**: every call except `/health`, `/capabilities` and `/public` needs the `X-BNF: 1` header and a session cookie. Roles: guest, desk, service, manager.
- **API → Postgres (Neon)**: JSONB documents behind a small query layer (`backend/db.js`). All values are passed as SQL parameters.
- **API → Groq (optional)**: only words from a fixed list are sent; the reply must be one of eight labels.
- **Static files**: `frontend/` and `assets/` only. No uploads, no WebSockets, no payments, no OAuth, no JWT.

## Findings that need a fix

| # | Vulnerability | Severity | Where | What happens | Recommended fix | Status |
|---|---|---|---|---|---|---|
| F1 | Account lockout can be abused (rate limit / DoS) | Medium | `backend/server.js:157-170` | Lockout counts failures per username only. Anyone can type 5 wrong passwords for `admin` and lock the manager out for 15 minutes, again and again. There is also no per-address limit, so passwords can be sprayed across many accounts. | Count failures per username **and** client address (Vercel's `x-vercel-forwarded-for`), plus a per-address cap on sign-in and sign-up. | Fixed |
| F2 | No limit on guest sign-ups and bookings (inventory hoarding) | Medium | `server.js:146` (register), `actions.js:84-111` | Bookings need no payment and have no per-guest cap. One script can create accounts and book every room for 60 nights, blocking real guests. | Cap open bookings per guest (for example 3) and rate-limit sign-up per address. | Fixed |
| F3 | Vulnerable dependencies | Medium | `backend/package-lock.json` | `npm audit`: 1 critical (`proxy-addr`), 2 high (`body-parser`, `brace-expansion`), 4 moderate. The critical one only matters with `trust proxy`, which the app does not set; `brace-expansion`, `minimatch` and `semver` come from dev tools. All have fixes inside the current version ranges. `cors` is installed but never used. | `npm audit fix` (lockfile only), remove `cors`. | Fixed |
| F4 | Server fingerprint | Low | `server.js` (Express default) | Live API responses send `X-Powered-By: Express`. | `app.disable('x-powered-by')`; add a `Permissions-Policy` header. | Fixed |
| F5 | Collection names looked up on plain objects | Low | `operations.js:157,171,187` | `collection: "constructor"` passes the lookup and reaches the database as a table name. No injection (the name has no quotes), but it causes a 503 and an error log. Manager or desk only. | Use `Object.hasOwn` for these lookups. | Fixed |
| F6 | Table maintenance check is not atomic | Low | `operations.js:121-127` (new in #17) | A booking made in the same instant as a maintenance switch can leave a reserved table in maintenance. | Run the check and update in one transaction, as rooms already do. | Fixed |

## Checks that passed or do not apply

| # | Category | Result | Evidence |
|---|---|---|---|
| 1 | Broken access control | Pass | Every staff action checks `user.role` on the server (`actions.js:85,114,147,152`, `operations.js:81,117,159,189`, `server.js:240`). Tests assert 403s. |
| 2 | IDOR / BOLA | Pass | Guests only get their own bookings (`operations.js:23`, `owner: user.id`). Drafts are bound to owner and session (`actions.js:243`). |
| 3 | Exposed API keys | Pass | `GROQ_API_KEY` and `DATABASE_URL` are read only on the server. Git history has only placeholder connection strings. `.env` is ignored and not served (the URL returns the guest page). |
| 4 | Price manipulation | Pass | Room totals, order prices and tax are computed on the server from the database (`actions.js:103,129-132`). A price change between review and confirm is rejected (`actions.js:252`). |
| 5 | Negative quantity | Pass | `number()` accepts whole numbers 1–100 only (`actions.js:10-13`); stays capped at 60 nights. |
| 6 | Fake payment | Not applicable | No payment integration. |
| 7 | Coupon / reward abuse | Not applicable | No coupons or rewards. |
| 8 | Privilege escalation | Pass | Sign-up always creates `guest` (`server.js:146`); the sign-in "portal" choice never grants a role (`server.js:174`). Only managers create staff. |
| 9 | Authentication / OTP bypass | Pass with F1 | bcrypt cost 12, 10–72 character passwords, lockout after 5 failures. No OTP. |
| 10 | Prompt injection | Pass | Only allow-listed words reach the model; the answer must be one of 8 labels (`insights.js:110-143`). Every proposed change still goes through server checks and a confirm step. |
| 11 | XSS | Pass | All record fields go through `esc()`; `notice()` uses `textContent`; CSP `script-src 'self'` blocks inline scripts. |
| 12 | Malicious file upload | Not applicable | No uploads. |
| 13 | Environment variable exposure | Pass | See 3. Unverified: whether `BNF_ADMIN_PASSWORD` is still set on Vercel (README says to remove it after the first start). |
| 14 | SQL / NoSQL injection | Pass | Values are SQL parameters (`db.js:26-49`); sort keys are stripped to word characters; IDs pass through `clean()`. |
| 15 | JWT | Not applicable | Opaque random session tokens, stored hashed. |
| 16 | Rate limit / DoS | See F1, F2 | Request bodies capped at 24 KB. No general rate limit. |
| 17 | Row-level security | Not applicable | One app database role; access is enforced in the API. Unverified: the Neon role's privileges (it can likely alter tables). |
| 18 | Predictable tokens | Pass | `crypto.randomBytes(32)` and `randomUUID()`. |
| 19 | CSRF | Pass | `SameSite=Strict` cookie plus the required `X-BNF` header; no state changes on GET. |
| 20 | CORS | Pass | No CORS headers are sent, so other sites cannot read responses. |
| 21 | SSRF | Pass | The only outbound call is a fixed Groq URL. |
| 22 | Session management | Pass | HttpOnly, Secure on Vercel, SameSite=Strict, 8-hour expiry, new token per sign-in, sign-out and password change end other sessions, deactivation ends all sessions. |
| 23 | OAuth / SSO | Not applicable | None. |
| 24 | Prototype pollution | Pass with F5 | No deep merges of request data; updates use field allowlists. |
| 25 | ReDoS | Pass | Server regexes are simple and inputs are capped at 100 characters. |
| 26 | WebSocket hijacking | Not applicable | None. |
| 27 | Server-side template injection | Not applicable | No server templates. |
| 28 | Dependency vulnerabilities | See F3 | |
| 29 | Mass assignment | Pass | Create and edit build records from explicit fields (`operations.js:89-112,146-151`). |
| 30 | Security misconfiguration | Pass with F4 | Live: HSTS (preload), CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`. Errors return a generic message; `/admin` is `noindex` (after #18). |

## Fixes (branch `fix/security-audit`)

1. **F1** (`server.js`): failed sign-ins count per *username + address* (5 in 15 minutes) and per *address* (30 in 15 minutes); sign-ups are capped at 10 per address per 15 minutes. On Vercel the address comes from `x-vercel-forwarded-for`, which Vercel sets; elsewhere from the socket, so the header cannot be faked. Tests: the lock row is keyed `name|address`, never the bare username; a busy address gets 429 for sign-in and sign-up.
2. **F2** (`actions.js`): a guest can hold at most 3 confirmed or checked-in bookings. Test: the 4th is refused with 409.
3. **F3** (`package.json`, lockfile): `cors` removed, `npm audit fix`, express 4.22.2 → 4.22.3 for `qs`. `npm audit` now reports 0 vulnerabilities.
4. **F4** (`server.js`, `vercel.json`): `X-Powered-By` off; `Permissions-Policy` turns off camera, microphone, location and payment. Test: header checks.
5. **F5** (`operations.js`): `Object.hasOwn` / explicit lists for collection names. Tests: `constructor` and `__proto__` get 400.
6. **F6** (`operations.js`, `actions.js`): the maintenance switch locks the table row first, then checks reservations, in one transaction; bookings lock the same row and are refused if it is in maintenance.

This audit does not prove the app is secure. It covers the code as of this date. Nothing was load-tested, and the Vercel and Neon account settings were not reviewed.
