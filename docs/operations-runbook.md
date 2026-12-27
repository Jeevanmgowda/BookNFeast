# BookNFeast operations runbook

This runbook is the day-to-day guide for running BookNFeast: the guest site, the staff dashboard, the API, the Postgres database and the optional Groq integration. Each section has a purpose, a checklist, the steps to take, and what to do when something goes wrong.

Use the table of contents to jump to a section. Every procedure is written so a new team member can follow it without prior context.

## Contents

1. [Daily opening checklist](#1-daily-opening-checklist) — What to verify before the first guest arrives.
2. [Daily closing checklist](#2-daily-closing-checklist) — What to reconcile at the end of service.
3. [Front desk procedures](#3-front-desk-procedures) — Arrivals, departures, room moves and walk-ins.
4. [Restaurant procedures](#4-restaurant-procedures) — Seatings, orders, bills and table turnover.
5. [Manager procedures](#5-manager-procedures) — Catalog, staff accounts, pricing and reports.
6. [Guest account support](#6-guest-account-support) — Sign-up, sign-in and password help.
7. [Booking conflicts and overrides](#7-booking-conflicts-and-overrides) — When availability changes between preview and confirm.
8. [Database operations](#8-database-operations) — Backups, restores, schema and the JSONB collections.
9. [Deployment and rollback](#9-deployment-and-rollback) — Vercel builds, environment variables and reverting a release.
10. [Environment variables](#10-environment-variables) — Every setting the server reads and what it does.
11. [Monitoring and health checks](#11-monitoring-and-health-checks) — Endpoints, logs and what a healthy system looks like.
12. [Incident response](#12-incident-response) — Triage steps for the most common failures.
13. [Security operations](#13-security-operations) — Rate limits, sessions, roles and audit review.
14. [Assistant and Groq operations](#14-assistant-and-groq-operations) — Quotas, fallbacks and privacy rules.
15. [Reporting and exports](#15-reporting-and-exports) — CSV downloads, revenue windows and forecast caveats.
16. [Data retention and cleanup](#16-data-retention-and-cleanup) — Expired sessions, drafts and old records.
17. [Onboarding a new team member](#17-onboarding-a-new-team-member) — Accounts, access and first-week tasks.
18. [Troubleshooting reference](#18-troubleshooting-reference) — Symptom, cause and fix tables.
19. [Glossary](#19-glossary) — Terms used across the app and this runbook.
20. [Change log](#20-change-log) — How this runbook is maintained.

## 1. Daily opening checklist

Run this before the first guest arrives. It takes about ten minutes.

**Checklist**

- [ ] Open the staff dashboard at /admin and sign in with your staff account.
- [ ] Confirm the dashboard loads today's arrivals, departures and dinner seatings.
- [ ] Check the setup checklist is complete: rooms, tables and menu items exist.
- [ ] Review any rooms or tables in maintenance and confirm they are intentional.
- [ ] Scan yesterday's activity log for unexpected cancellations or edits.
- [ ] Confirm the guest site at / shows room types and the menu.
- [ ] Check that the assistant answers a simple question such as "weekly revenue".

**Steps**

1. Sign in at /admin. If the sign-in fails, check the account is active in Staff.
2. Open the dashboard. The date line should show today in Indian Standard Time.
3. Open Rooms and confirm every room that should be sellable is marked available.
4. Open Tables and confirm the dining room layout matches the floor.
5. Open Menu and confirm dishes that are out of stock are marked unavailable.
6. Open Reports and note the seven-day revenue and occupancy figures for the day.
7. Open Bookings and review arrivals for today; flag any guest with special requests.

> **Note:** The property clock is Indian Standard Time. Dates and seating times are stored in IST and shown in IST.

## 2. Daily closing checklist

Run this after the last seating to close the day cleanly.

**Checklist**

- [ ] Settle every open bill on the Orders page.
- [ ] Check out guests who departed today.
- [ ] Confirm no table is left occupied with no open bill.
- [ ] Review the day's activity log for edits and deletions.
- [ ] Confirm tomorrow's arrivals and dinner seatings look correct.
- [ ] Download the bookings and orders CSV for the day if the manager needs them.

**Steps**

1. Open Orders and filter to active bills. Settle each one from the table.
2. Open Bookings, find departures for today and check each guest out.
3. Open Tables and confirm every table is available or reserved, not occupied.
4. Open the Activity log and scan for anything you did not expect.
5. Open Reports and compare today's revenue with the forecast.
6. If a figure looks wrong, note the time and the record before changing anything.

> **Warning:** Never delete a record to fix a report. Edit or cancel it so the activity log keeps the history.

## 3. Front desk procedures

Arrivals, departures, room moves and walk-ins.

### 3.1 Checking a guest in

**Steps**

1. Open Bookings and find the guest by name or room number.
2. Confirm the status is confirmed and the arrival date is today.
3. Choose Check in. The app checks the room is not already occupied.
4. Review the summary and approve it.
5. Hand the guest their key and confirm the checkout date.

### 3.2 Checking a guest out

**Steps**

1. Open Bookings and find the guest by room number.
2. Confirm the status is checked in.
3. Choose Check out and approve the summary.
4. Confirm the room returns to available and can be sold tonight.

### 3.3 Moving a guest to another room

**Steps**

1. Cancel the existing booking only if the guest has not checked in.
2. Create a new booking for the new room for the same dates.
3. If the guest is already checked in, check them out and create a new booking, then check them in.
4. Note the reason in the activity log by editing the guest record if needed.

### 3.4 Walk-in booking

**Steps**

1. Open New reservation and choose Room or Room + dinner.
2. Pick the arrival and departure dates and the party size.
3. Choose an available room from the list.
4. Enter the guest name and review the price.
5. Approve the booking. The room is now held for the guest.

> **Note:** A guest account is only needed for the guest to see their own reservations online. Staff can book on behalf of a walk-in.

## 4. Restaurant procedures

Seatings, orders, bills and table turnover.

### 4.1 Seating a dinner reservation

**Steps**

1. Open Tables and find the table for the seating.
2. Open Orders and start an order for that table.
3. Add dishes and quantities, then review the bill.
4. Approve the order. The table becomes occupied and the seating is marked seated.

### 4.2 Settling a bill

**Steps**

1. Open Orders and find the active bill for the table.
2. Choose Settle bill and review the total.
3. Approve. The table returns to available.

### 4.3 Marking a dish unavailable

**Steps**

1. Open Menu and find the dish.
2. Toggle it unavailable. It disappears from the guest menu immediately.
3. Toggle it back when it is available again.

> **Note:** Only managers can toggle availability. Restaurant staff should ask a manager or use the assistant to flag the dish.

## 5. Manager procedures

Catalog, staff accounts, pricing and reports.

### 5.1 Adding a room

**Steps**

1. Open Rooms and choose Add.
2. Enter the room number, type, capacity and nightly price.
3. Save. The room appears in the public listing under its type.

### 5.2 Changing a price

**Steps**

1. Open Rooms or Menu and find the record.
2. Edit the price and save.
3. Existing confirmed bookings keep the price they were booked at.

### 5.3 Adding a staff account

**Steps**

1. Open Staff and choose Add.
2. Pick the role: manager, front desk or restaurant.
3. Set a username and a password of at least ten characters.
4. Share the credentials securely; the new staff member can change the password after signing in.

### 5.4 Deactivating a staff account

**Steps**

1. Open Staff and find the account.
2. Choose Deactivate. Every session for that account ends immediately.
3. Choose Activate to restore access.

> **Warning:** A manager cannot deactivate their own account. Use Change password instead.

## 6. Guest account support

Sign-up, sign-in and password help.

| Symptom | Likely cause | What to do |
|---|---|---|
| Guest cannot sign in | Wrong password or locked out | Wait 15 minutes or reset from the staff side if the account is staff |
| Guest sees "Choose Guest" | They picked the wrong portal | Ask them to choose Guest on the sign-in screen |
| Guest cannot book | Three open reservations already held | Cancel one or contact the front desk |
| Guest cannot order | Not checked in and no dinner today | Check in the stay or confirm the dinner seating |
| Guest forgot their username | Unknown | Ask for the email or phone used at sign-up and search the Guests page |

> **Note:** Guest accounts are created from the guest site. Staff accounts are created by a manager from the Staff page.

## 7. Booking conflicts and overrides

When availability changes between preview and confirm.

BookNFeast protects against double-booking with a preview and confirm step. A draft is priced and checked when previewed, then re-checked when confirmed. If anything changed in between, the confirm is rejected with a conflict.

### 7.1 Why a confirm can fail

| Reason | What the guest sees | Resolution |
|---|---|---|
| Room or table taken | Availability changed. Review another option. | Pick another room or time and preview again |
| Price changed | Availability changed. Review another option. | Preview again to see the new price |
| Draft expired | Draft expired. Review again. | Start the booking again |
| Open reservation limit | You can hold up to 3 open reservations. | Cancel one open reservation |

### 7.2 Two staff booking the same room

The first confirm wins. The second receives a conflict and must choose another room. This is enforced in a database transaction, so it holds even when the two requests arrive at the same instant.

### 7.3 Overriding a conflict

There is no silent override. To move a booking, cancel it and create a new one, or edit the booking dates from the staff side. Every change is written to the activity log.
## 8. Database operations

Backups, restores, schema and the JSONB collections.

BookNFeast stores data in Postgres, in the schema `booknfeast_live`. Each collection is a table of JSONB documents with one unique index on its key.

### 8.1 Collections and keys

| Collection | Unique key | Notes |
|---|---|---|
| users | username | Sign-in accounts with role and password hash |
| sessions | token | Hashed session tokens with expiry |
| rooms | number | Room inventory and nightly price |
| tables | number | Dining tables and section |
| menuItems | name | Dishes, categories and prices |
| bookings | id | Room stays and dinner reservations |
| orders | id | Restaurant and room-service bills |
| claims | slot | One row per held room night or table hour |
| drafts | id | Pending previews with fingerprints |
| reservations | id | Dining seatings tied to a booking |
| activity | id | Audit trail of approved changes |
| guests | id | Guest records |
| staff | id | Staff roster linked to users |
| loginAttempts | username | Failure and usage counters |

### 8.2 Taking a backup

Neon keeps a point-in-time history of the database (6 hours on the Free plan, longer on paid plans: check the project's *History retention* setting). That covers mistakes noticed the same day. For anything longer, take a dump:

**Steps**

1. From a trusted machine with the Postgres 16+ client: `pg_dump "$DATABASE_URL_UNPOOLED" --schema=booknfeast_live --format=custom --file=booknfeast-$(date +%F).dump` (use the direct, non-pooled address for dumps).
2. Store the file outside the application server, encrypted (it holds guest names and phone numbers and password hashes).
3. Record the date, schema name and file location in the operations log.
4. Do this at least weekly, and before any risky change (a large import, a manual SQL fix).

### 8.3 Restoring a backup

**Same-day mistake:** in Neon, use *Restore* to create a branch at a time before the mistake, check it, then restore the main branch from it (or point DATABASE_URL at the new branch).

**From a dump:**

1. Create a fresh database and run `pg_restore --no-owner --dbname="$NEW_URL" booknfeast-YYYY-MM-DD.dump`.
2. Point DATABASE_URL at the restored database.
3. Run the readiness check at /api/ready.
4. Sign in and confirm rooms, menu, bookings and staff are present.

> **Warning:** Never restore over the live database while staff are signed in. Switch the connection string instead and keep the old database for reconciliation.

### 8.4 Initializing a new database

**Steps**

1. Set DATABASE_URL and BNF_ADMIN_PASSWORD in the environment.
2. Run npm run db:init once from a trusted machine.
3. Sign in as admin and follow the setup checklist.
4. Remove BNF_ADMIN_PASSWORD from the runtime environment after initialization.

> **Note:** Initialization is idempotent. It creates missing tables and indexes and creates the first manager only if no manager exists.

## 9. Deployment and rollback

Vercel builds, environment variables and reverting a release.

### 9.1 How a deploy happens

**Steps**

1. Open a pull request. GitHub Actions runs the build check, the dependency audit and the unit, integration, feature and browser tests (`.github/workflows/test.yml`). Vercel builds a preview deployment of the branch.
2. Merge only when the `test` check is green. To make that a rule, add a branch protection rule for `main` in GitHub (Settings → Branches) that requires the `test` status check.
3. Vercel builds the commit on main: it installs the backend dependencies, which runs `build-ui.js` (Chart.js copy, combined stylesheets, versioned asset addresses).
4. The new deployment becomes the production URL. Check `/api/ready` returns `ready: true`.

> **Note:** If a push to main shows no new deployment in Vercel within two minutes, open the project's Settings → Git page and confirm the connected repository is Jeevanmgowda/BookNFeast (not another repository).

### 9.2 Rollback

**Steps**

1. Open the Vercel dashboard for the project → Deployments.
2. Find the last known good production deployment.
3. Use *Instant Rollback* (or *Promote to Production*) on it.
4. Confirm `/api/ready` returns `ready: true` and the guest site loads.
5. Revert the bad commit on main with a pull request, so the next deploy does not bring it back.

To switch one feature off without a rollback, set `BNF_FLAGS` (for example `guest-ordering=off`) and redeploy; see 10.

> **Note:** Rollback switches the app code. Database changes are additive, so an older deployment still reads the same schema.

### 9.3 Environment variables on Vercel

| Variable | Required | Purpose |
|---|---|---|
| DATABASE_URL | yes | Postgres connection string |
| BNF_ADMIN_PASSWORD | once | Initial manager password; remove after first start |
| GROQ_API_KEY | no | Enables cloud intent classification for the assistant |
| GROQ_MODEL | no | Model name for Groq; defaults to openai/gpt-oss-20b |
| PORT | no | Local port; defaults to 3000 |
| BNF_TOTP_KEY | recommended | Encryption key for two-step sign-in secrets |
| BNF_FLAGS | no | Kill switches |
| LOG_LEVEL | no | Log detail |

**Staging (preview) database.** The Neon integration creates a database branch named `preview/<git-branch>` for each Git branch that gets a preview deployment, copied from production's data at that moment, and injects its credentials into the preview at deploy time. They are not shown in Vercel's environment variable list, which shows only the shared Production values. Later previews of the same Git branch reuse its database branch.

To confirm a preview is isolated, open `/api/ready` on production and on the preview (preview URLs need you to be signed in to Vercel). Compare `branch.id`: they must differ, and `branch.source` must be `neon-timeline`. If they match, the preview is writing to production. Check Vercel → Storage → the Neon database → Projects → BookNFeast → *Update Project Connection*, and select Preview under *Create database branch for deployment*.

Preview branches hold copies of real guest data: keep preview URLs private, and delete old `preview/*` branches in the Neon Console when their pull requests close.

## 10. Environment variables

Every setting the server reads and what it does.

| Name | Default | Effect |
|---|---|---|
| DATABASE_URL | none | Postgres connection string. Without it the API cannot serve data |
| BNF_ADMIN_PASSWORD | none | Password for the first manager account, at least 12 characters |
| GROQ_API_KEY | none | When set, the assistant may call Groq to classify the request |
| GROQ_MODEL | openai/gpt-oss-20b | Model used for classification |
| PORT | 3000 | Port the Express server listens on locally |
| BNF_TOTP_KEY | none | 32-byte key (64 hex characters, `openssl rand -hex 32`) that encrypts two-step sign-in secrets. Without it two-step sign-in is not offered. Keep it stable and secret; changing it locks out every two-step setup (users recover with a recovery code or a manager password reset) |
| BNF_FLAGS | all on | Comma-separated kill switches: `signup=off` stops new guest accounts, `assistant-cloud=off` stops Groq calls (built-in answers still work), `guest-ordering=off` stops online food orders |
| LOG_LEVEL | info | `error`, `warn`, `info` (one line per API request) or `debug` |
| NODE_ENV | development | Set to production to mark cookies secure and, outside Vercel, send HSTS |
| VERCEL | unset | Set by Vercel; enables automatic initialization and proxy address handling |
| BNF_SANDBOX | unset | Set by the test sandbox; skips automatic initialization |

Settings are checked at startup (`backend/config.js`). A malformed value (a non-Postgres `DATABASE_URL`, a short `BNF_ADMIN_PASSWORD`, a wrong-length `BNF_TOTP_KEY`, a bad `BNF_FLAGS`) stops the API with a 503 and a `config` error line naming the variable, never its value. Missing recommended settings are logged as warnings.

> **Note:** Never commit a real .env file. The repository ignores it and serves only frontend/ and assets/ as static files.

## 11. Monitoring and health checks

Endpoints, logs and what a healthy system looks like.

| Endpoint | Expected | Meaning |
|---|---|---|
| /api/health | 200 { ok: true } | The process is up and its settings are valid (no database call) |
| /api/capabilities | 200 { database, cloud, setup, features } | Whether the database is configured, setup is complete, and which flags are on |
| /api/ready | 200 { ready: true, database: "up", ms } | The database is reachable and initialized; 503 otherwise. Point an uptime monitor here (no header or session needed) |
| / | 200 | The guest site loads |
| /admin/ | 200 | The staff dashboard loads |

### 11.1 What a healthy system looks like

**Checklist**

- [ ] /api/health returns 200 within a second.
- [ ] /api/capabilities reports database true and setup false.
- [ ] The guest site shows room types and the menu.
- [ ] The staff dashboard loads and today's arrivals are visible.
- [ ] The assistant answers "weekly revenue" from built-in data.

### 11.2 Reading the logs

Logs are JSON, one object per line, in Vercel → Project → Logs (or the Render log stream). Passwords, tokens, cookies, codes, phone numbers and emails are masked before anything is written.

| `msg` | Level | Meaning |
|---|---|---|
| `request` | info / warn / error | One per API call: `requestId`, `method`, `path`, `status`, `ms`, `role`, `stage` |
| `unhandled` | error | A real server failure, with the error and stack. Users see "Something went wrong" and the `requestId` |
| `client` | error | An uncaught error in a visitor's browser: message, script, line, stack, page |
| `db retry` | warn | A dropped or refused database connection was retried once |
| `config` | error / warn | A setting is malformed (error) or a recommended one is missing (warn) |
| `ready` | error | `/api/ready` could not reach the database |

To trace a complaint, ask for the time and, if shown, the request ID, and search the logs for it. Filter on `"level":"error"` to see only failures; a rising count of `client` lines after a deploy means the new release broke something in the browser.
## 12. Incident response

Triage steps for the most common failures.

### 12.1 The site is down

**Steps**

1. Check /api/health. If it fails, the process is not running or the deployment failed.
2. Open the Vercel dashboard and check the latest deployment status.
3. If the deployment failed, read the build log and roll back if needed.
4. If the process is up but data is missing, check /api/ready.

### 12.2 Sign-in fails for everyone

**Steps**

1. Check /api/ready. A 503 means the database is not initialized.
2. Confirm DATABASE_URL is set on the deployment.
3. Confirm the manager account exists by checking the users collection.

### 12.3 Guests cannot book

**Steps**

1. Confirm rooms exist and are marked available.
2. Confirm the dates are in the future and the stay is at most 60 nights.
3. Check the guest has fewer than three open reservations.
4. Check the room is not held by another booking for those dates.

### 12.4 Bills will not settle

**Steps**

1. Confirm the order status is active.
2. Confirm the staff account has the restaurant or manager role.
3. Settle from the Orders page; the table should return to available.

### 12.5 A rate limit is blocking a user

Rate limits reset after 15 minutes. If a legitimate user is blocked, wait for the window to pass or clear the matching row in loginAttempts from the database console.
## 13. Security operations

Rate limits, sessions, roles and audit review.

### 13.1 Roles

| Role | Can see | Can change |
|---|---|---|
| guest | Own bookings and orders, public menu | Own bookings and orders |
| desk | Bookings, rooms, guests, tables | Bookings, check-in, check-out, guest records |
| service | Tables, orders, menu, dinner bookings | Orders, bills, table status |
| manager | Everything | Catalog, staff, availability, reports, exports |

### 13.1.1 Two-step sign-in

Any account can turn on two-step sign-in in Settings (an authenticator-app code at each sign-in). Recommend it for every manager and staff account.

- **Staff lost their phone:** a manager resets the account's password (Staff page). That also turns two-step sign-in off; the staff member sets it up again.
- **The manager lost their phone:** sign in with one of the 8 recovery codes saved at setup, then turn two-step off and on again in Settings to get new codes.
- **The manager lost the phone and the codes:** run `UPDATE booknfeast_live.users SET doc = doc || '{"totp":null,"recovery":null,"totpStep":null}' WHERE doc->>'username' = 'admin';` in the Neon SQL editor, then set it up again.
- **BNF_TOTP_KEY changed or was lost:** existing setups cannot be read. Restore the old key, or turn two-step off for affected accounts as above.

### 13.2 Rate limits

| Action | Limit | Window |
|---|---|---|
| Failed sign-ins per username and address | 5 | 15 minutes |
| Failed sign-ins per address | 30 | 15 minutes |
| New guest accounts per address | 10 | 15 minutes |
| Assistant questions per user | 20 | 15 minutes |

### 13.3 Session controls

**Checklist**

- [ ] Sessions expire after eight hours.
- [ ] Signing out ends every session for the account.
- [ ] Changing a password ends other sessions.
- [ ] Deactivating a staff account ends all its sessions.
- [ ] Cookies are HttpOnly and SameSite=Strict.

### 13.4 Reviewing the audit trail

**Steps**

1. Open the Activity log as a manager.
2. Filter by kind: edit, delete, order, check-in, check-out, cancel.
3. Confirm each entry matches the actor and the time.
4. Report anything unexpected to the manager on duty.

## 14. Assistant and Groq operations

Quotas, fallbacks and privacy rules.

The assistant answers questions such as "weekly revenue", "occupancy tomorrow" and "Check in room 105". It works without Groq using built-in rules. When GROQ_API_KEY is set, it may ask Groq to classify the request into one of eight labels.

### 14.1 Privacy rules

**Checklist**

- [ ] Only allow-listed words leave the server.
- [ ] Guest names, phone numbers, dates, quantities and totals are never sent.
- [ ] The model returns one label; it never sees or writes database records.
- [ ] Every proposed change still goes through preview and confirm.

### 14.2 When Groq is down

A failed call or a quota limit falls back to the built-in rules. The assistant still answers. No paid fallback is configured.
### 14.3 Checking the assistant

| Question | Expected |
|---|---|
| weekly revenue | Seven-day completed sales total |
| occupancy tomorrow | Rooms booked and expected occupancy |
| Check in room 105 | A review prompt for that stay |
| zzzz | A help message with example prompts |

## 15. Reporting and exports

CSV downloads, revenue windows and forecast caveats.

### 15.1 CSV exports

**Steps**

1. Open Reports as a manager.
2. Choose Bookings CSV, Orders CSV or Revenue CSV.
3. The file downloads with today's date in the name.
4. Open it in Excel, Sheets or Numbers.

### 15.2 What each export contains

| Export | Columns |
|---|---|
| Bookings | Booking ID, Guest, Room, Table, Check in, Check out, Time, Party, Amount, Status |
| Orders | Order ID, Table, Room, Items, Subtotal, Tax, Total, Status, Created, Completed |
| Revenue | Date, Hotel, Dining, Total |

### 15.3 Forecast caveats

**Checklist**

- [ ] Estimates average the previous four matching weekdays.
- [ ] Room and restaurant estimates need at least 28 active sales days within 63 days.
- [ ] Unusual days are flagged beyond 40% of the comparison average.
- [ ] The dashboard withholds revenue forecasts if the comparison wins.
- [ ] Small datasets, seasonality and events can materially affect results.

> **Note:** Verify estimates against actual history before using them for operational decisions.

## 16. Data retention and cleanup

Expired sessions, drafts and old records.

The app cleans up expired sessions and drafts on every sign-in. Staff screens load the last 90 days of history; older records are available through the history endpoint.

### 16.1 What is kept

| Record | Retention | Notes |
|---|---|---|
| Sessions | Until expiry, then removed on next sign-in | Eight-hour lifetime |
| Drafts | Until expiry, then removed on next sign-in | Fifteen-minute lifetime |
| Bookings | Kept indefinitely | Older than 90 days served by history |
| Orders | Kept indefinitely | Completed bills stay for reporting |
| Activity | Kept indefinitely | Audit trail |
| Login attempts | Overwritten per window | Counters reset after 15 minutes |

### 16.2 Archiving old records

**Steps**

1. Export the bookings and orders CSV for the period.
2. Store the export in the operations archive.
3. Only delete old records after the archive is confirmed.

## 17. Onboarding a new team member

Accounts, access and first-week tasks.

### 17.1 First day

**Checklist**

- [ ] Create a staff account with the right role.
- [ ] Share the credentials securely.
- [ ] Ask them to sign in and change the password.
- [ ] Walk through the dashboard for their role.

### 17.2 First week

| Day | Task |
|---|---|
| 1 | Sign in, change password, explore the dashboard |
| 2 | Shadow a check-in and a check-out |
| 3 | Shadow a dinner seating and bill settlement |
| 4 | Review the activity log and the reports page |
| 5 | Complete a practice booking and cancel it |

> **Note:** Staff accounts are separate from guest accounts. Never share a manager account between people.

## 18. Troubleshooting reference

Symptom, cause and fix tables.

| Symptom | Cause | Fix |
|---|---|---|
| 503 Service unavailable | Database unreachable or not initialized | Check /api/ready and DATABASE_URL |
| 400 Missing request header | X-BNF header not sent | Use the app UI or send X-BNF: 1 |
| 400 Send valid JSON | Malformed JSON body | Fix the request body |
| 401 Please sign in again | Session expired or signed out | Sign in again |
| 403 Access denied | Role not allowed for this action | Use an account with the right role |
| 409 Availability changed | Room or table taken or price changed | Preview again and choose another option |
| 409 Already exists | Duplicate room number, table number or username | Use a different value |
| 429 Too many failed sign-ins | Rate limit hit | Wait 15 minutes |
| 429 Too many assistant questions | Assistant limit hit | Wait 15 minutes |
| 413 Request body is too large | Body over 24 KB | Send a smaller request |

### 18.1 Checking a specific record

**Steps**

1. Use the search box in the dashboard to find the record by name or number.
2. Open the matching page and confirm the record status.
3. Check the activity log for recent changes to that record.

## 19. Glossary

Terms used across the app and this runbook.

| Term | Meaning |
|---|---|
| Booking | A room stay, a dinner reservation, or both |
| Claim | One held room night or one held table hour |
| Draft | A previewed booking or order waiting for confirmation |
| Preview | The priced, availability-checked step before confirm |
| Confirm | The transactional step that saves a draft |
| Seating | A one-hour dinner slot at a table |
| Stay | A room booking from check-in to check-out |
| Open reservation | A confirmed booking not yet completed or cancelled |
| Maintenance | A room or table taken out of service |
| Instant recall | Not used in this app; see the assistant for question answering |
| IST | Indian Standard Time, the property clock |
| JSONB | The Postgres column type that stores each document |
| Schema | The Postgres namespace booknfeast_live |
| Portal | The sign-in choice: guest, manager or staff |

## 20. Change log

How this runbook is maintained.

This runbook is updated whenever a procedure changes. Add a dated entry below when you change a step.

| Date | Change | Author |
|---|---|---|
| 2026-12-20 | Initial runbook covering daily operations, database, deployment, security and troubleshooting | BookNFeast team |

### 20.1 How to update this runbook

**Steps**

1. Make the change on a docs/ branch.
2. Keep each section short and procedural.
3. Add a dated entry to the change log.
4. Open a pull request and request review.

## Appendix A. Room type reference

Standard, Deluxe, Suite and Presidential rooms and what each includes.

| Type | Capacity | Typical price | Amenities |
|---|---|---|---|
| Standard | 2 | 2500 | AC, WiFi, TV |
| Deluxe | 2 | 4500 | AC, WiFi, TV, city view |
| Suite | 4 | 8000 | AC, WiFi, TV, lounge, bathtub |
| Presidential | 4 | 15000 | AC, WiFi, TV, lounge, terrace, butler |

## Appendix B. Menu categories

Starters, mains, breads, rice, desserts and drinks.

| Category | Examples |
|---|---|
| Starters | Paneer tikka, spring rolls |
| Mains | Butter chicken, dal tadka, fish curry |
| Breads | Aloo paratha, naan |
| Rice | Biryani, jeera rice |
| Desserts | Gulab jamun, kheer |
| Drinks | Mango lassi, masala chai |

## Appendix C. Seating times

Dinner seatings run on the hour from noon through 9 pm.

| Time | Note |
|---|---|
| 12:00 | Lunch seating |
| 13:00 | Lunch seating |
| 19:00 | Dinner seating |
| 20:00 | Dinner seating |
| 21:00 | Last seating |

## Appendix D. Pricing rules

Room totals are nights times nightly price; bills add 5% tax.

Room total = nights × nightly price. Bill subtotal = sum of quantity × price. Tax = round(subtotal × 0.05). Total = subtotal + tax.

## Appendix E. Activity kinds

The kinds written to the activity log and what each means.

| Kind | Meaning |
|---|---|
| edit rooms | A room record was edited |
| delete rooms | A room was deleted |
| order | An order was created or settled |
| check-in | A guest was checked in |
| check-out | A guest was checked out |
| cancel | A booking was cancelled |

## Appendix F. Status values

Booking, order, room and table status values.

| Field | Values |
|---|---|
| booking status | confirmed, checked-in, checked-out, seated, completed, cancelled |
| order status | active, completed, cancelled |
| room status | available, maintenance |
| table status | available, occupied, maintenance, reserved |

## Appendix G. Error messages

Common error messages and what to tell the user.

| Message | Meaning |
|---|---|
| Check username and password | Sign-in failed |
| Too many failed sign-ins | Rate limit on sign-in |
| Please sign in again | Session expired |
| Access denied | Role not allowed |
| Availability changed | Conflict on confirm |
| Draft expired | Preview older than 15 minutes |

## Appendix H. API quick reference

The most-used routes and their bodies.

| Route | Body |
|---|---|
| /api/login | { username, password } |
| /api/state | none |
| /api/options | { kind, party, checkIn, checkOut } |
| /api/preview | booking or order input |
| /api/confirm | { id } |
| /api/assistant | { message } |
| /api/export | { kind } |
| /api/search | { q } |

## Appendix I. Keyboard and command center

Shortcuts for the dashboard.

Press / for Ask Feast and Ctrl K for the Command Center. Type a command such as "Book a room and dinner for two tomorrow at 8 pm", "Check in room 105" or "Weekly revenue". Every change is shown for review before it is saved.

## Appendix J. Sample day walkthrough

A full day from opening to closing.

**Steps**

1. Open the dashboard and review arrivals for today.
2. Check in the first arrival and hand over the key.
3. Seat the first dinner reservation and start an order.
4. Settle the bill and confirm the table is available again.
5. Check out the departing guest and confirm the room is available.
6. Review the activity log and the reports page.
7. Download the day's CSV exports if needed.

### Deep dive: Room inventory management

- Keep one record per physical room. The room number is the unique key.
- Set capacity to the maximum number of guests the room sleeps.
- Set the nightly price to the standard rate; seasonal pricing is handled by editing the price.
- Use maintenance status for rooms that are being cleaned or repaired.
- A room with a confirmed or checked-in booking cannot be deleted or put into maintenance.

### Deep dive: Table layout management

- Keep one record per physical table. The table number is the unique key.
- Set capacity to the maximum party size the table seats.
- Use the section field for the area: indoor, terrace, patio.
- A table with an open bill cannot be deleted or put into maintenance.
- A table with an upcoming confirmed reservation cannot be put into maintenance.

### Deep dive: Menu management

- Each dish has a name, category, price and availability flag.
- Unavailable dishes disappear from the guest menu immediately.
- Prices are stored in whole rupees.
- Dish photos are served from the assets folder.
- Guests can filter the menu by category and vegetarian flag.

### Deep dive: Guest records

- Guest records hold a name and phone number for staff reference.
- Guest sign-in accounts are separate from guest records.
- Front desk staff can add and edit guest records.
- Guest records are never exposed on the public listing.

### Deep dive: Booking lifecycle

- A booking starts as confirmed when the guest or staff approves the preview.
- Check-in moves a room booking to checked-in on the arrival date.
- Check-out moves a checked-in booking to checked-out and frees the room.
- Cancel moves a confirmed booking to cancelled and releases its claims.
- A dinner booking moves to seated when an order starts, then completed when the bill is settled.

### Deep dive: Order lifecycle

- An order starts as active when approved.
- Settling the bill moves it to completed and records the completion time.
- A table order marks the table occupied until the bill is settled.
- A guest room-service order does not hold a table.
- Guests can hold at most three active orders at a time.

### Deep dive: Reports explained

- Recent: the last seven complete days of hotel and dining revenue.
- Forecast: the next seven days, estimated from the last four matching weekdays.
- Anomalies: days more than 40% away from the comparison average.
- Peak: the busiest ordering hour in the last 63 days.
- More: popular dishes, weekly cancellations, room and table use, returning guests.

### Deep dive: Backup checklist

- Confirm the backup completed and its size looks right.
- Store a copy outside the provider.
- Record the date, schema and who ran it.
- Test a restore into a scratch database at least once a quarter.
- Never restore over live data while staff are signed in.

### Deep dive: Release checklist

- All tests pass on the pull request.
- The change has one review.
- The commit message follows Conventional Commits.
- Merge to main and watch the Vercel build.
- Confirm /api/health and the guest site after the deploy.
- Tag the release on main.

## Frequently asked questions

**Why does confirm sometimes fail?**

Availability or price changed between preview and confirm. Preview again.

**Can a guest see other guests' bookings?**

No. Guests only receive their own bookings and orders.

**Can staff see the manager report?**

No. Only managers receive the report and the staff roster.

**How do I take a room out of service?**

Open Rooms, choose the room and toggle availability to maintenance.

**Why can't I delete a room?**

It has a confirmed or checked-in booking. Cancel or check out the booking first.

**How long does a session last?**

Eight hours. Signing out ends every session for the account.

**How do I reset a staff password?**

Open Staff as a manager and choose Reset password.

**Can I change my own username?**

Yes, from Settings, with your current password.

**How do I export data?**

Open Reports as a manager and choose Bookings, Orders or Revenue CSV.

**Why is the assistant not using Groq?**

GROQ_API_KEY is not set or the call failed. It falls back to built-in rules.

**What happens when a guest cancels?**

The booking is cancelled and its room nights or table hours are released.

**How many open reservations can a guest hold?**

Three. Cancel one before booking another.

**How many active orders can a guest hold?**

Three. Settle one before ordering again.

**What is the property time zone?**

Indian Standard Time.

**How far ahead can a guest book?**

Up to 60 nights per stay; dates must be today or later.

**What are the dinner seating times?**

On the hour from noon through 9 pm, one hour each.

**Is there a payment step?**

No. Nothing is charged online; bills are settled by staff.

**How do I mark a dish unavailable?**

Open Menu as a manager and toggle availability.

**Where is the activity log?**

The Activity log page in the staff dashboard, manager only.

**How do I roll back a deploy?**

Promote the last good deployment in the Vercel dashboard.

**Why does the public listing hide a room?**

It is in maintenance. Toggle it back to available.

**Can two staff book the same room?**

Only one confirm wins. The other receives a conflict.

**How is the bill total calculated?**

Subtotal plus 5% tax, rounded to the rupee.

**What does the search box search?**

The collections your role can see: bookings, guests, rooms, tables, menu, orders.

**How do I add a staff account?**

Open Staff as a manager and choose Add.

**Why did my sign-in get blocked?**

Too many failed attempts. Wait 15 minutes.

**Can a manager deactivate themselves?**

No. Use Change password instead.

**What does maintenance mean for a table?**

The table is out of service and drops out of dining search.

**How do I see older bookings?**

Use the history endpoint or the Bookings page paging.

**What is a claim?**

One held room night or one held table hour.

## Quick card: Manager

A one-page summary for the manager role.

### You can

- See every page and report
- Add and edit rooms, tables, menu and staff
- Toggle availability
- Export CSV reports
- Manage staff accounts

### You cannot

- Deactivate your own account
- Delete a room or table with an open booking or bill

### First thing to check

Open Reports and confirm the seven-day revenue and occupancy.

## Quick card: Front desk

A one-page summary for the front desk role.

### You can

- See bookings, rooms, guests and tables
- Check guests in and out
- Cancel bookings
- Add and edit guest records

### You cannot

- See the manager report
- Manage staff accounts
- Settle bills

### First thing to check

Open Bookings and review today's arrivals and departures.

## Quick card: Restaurant

A one-page summary for the restaurant role.

### You can

- See tables, orders, menu and dinner bookings
- Start orders and settle bills
- View today's seatings

### You cannot

- See the manager report
- Add catalog records
- Toggle availability

### First thing to check

Open Tables and review today's seatings.

## Quick card: Guest

A one-page summary for the guest role.

### You can

- See public rooms and menu
- Book a room, a table or both
- Order to the room while checked in
- See and cancel own reservations

### You cannot

- See other guests' data
- Change prices
- Hold more than three open reservations

### First thing to check

Open the guest site and confirm rooms and menu are visible.

### Page guide: Dashboard

The landing page after sign-in. Shows today's timeline, attention items and KPIs for your role.

**What to check**

- The page loads without an error notice.
- The data matches what you expect for today.
- Any action you take is confirmed in the activity log.

### Page guide: New reservation

Create a room, dinner or combined booking. Pick dates, party size, room and table, then preview and confirm.

**What to check**

- The page loads without an error notice.
- The data matches what you expect for today.
- Any action you take is confirmed in the activity log.

### Page guide: Bookings

Every booking in the 90-day window. Filter by status, check in, check out or cancel.

**What to check**

- The page loads without an error notice.
- The data matches what you expect for today.
- Any action you take is confirmed in the activity log.

### Page guide: Rooms

Room inventory. Add, edit, delete and toggle availability.

**What to check**

- The page loads without an error notice.
- The data matches what you expect for today.
- Any action you take is confirmed in the activity log.

### Page guide: Tables

Dining tables. Add, edit, delete and toggle availability.

**What to check**

- The page loads without an error notice.
- The data matches what you expect for today.
- Any action you take is confirmed in the activity log.

### Page guide: Orders

Restaurant and room-service bills. Start, review and settle.

**What to check**

- The page loads without an error notice.
- The data matches what you expect for today.
- Any action you take is confirmed in the activity log.

### Page guide: Menu

Dishes. Add, edit, delete and toggle availability.

**What to check**

- The page loads without an error notice.
- The data matches what you expect for today.
- Any action you take is confirmed in the activity log.

### Page guide: Guests

Guest records. Add and edit contact details.

**What to check**

- The page loads without an error notice.
- The data matches what you expect for today.
- Any action you take is confirmed in the activity log.

### Page guide: Staff

Staff accounts. Add, reset password, rename, deactivate and activate.

**What to check**

- The page loads without an error notice.
- The data matches what you expect for today.
- Any action you take is confirmed in the activity log.

### Page guide: Reports

Revenue, forecast, anomalies, kitchen demand and CSV exports.

**What to check**

- The page loads without an error notice.
- The data matches what you expect for today.
- Any action you take is confirmed in the activity log.

### Page guide: Settings

Your own account: change password, rename, sign out other devices.

**What to check**

- The page loads without an error notice.
- The data matches what you expect for today.
- Any action you take is confirmed in the activity log.

### Page guide: Activity log

Audit trail of approved changes, newest first.

**What to check**

- The page loads without an error notice.
- The data matches what you expect for today.
- Any action you take is confirmed in the activity log.

## Periodic review: Daily

- [ ] Review arrivals and departures
- [ ] Settle open bills
- [ ] Scan the activity log
- [ ] Confirm the guest site loads

## Periodic review: Weekly

- [ ] Review the seven-day revenue and occupancy
- [ ] Check staff accounts are current
- [ ] Review unusual sales flags
- [ ] Confirm backups ran

## Periodic review: Monthly

- [ ] Review room and menu pricing
- [ ] Review staff roles and access
- [ ] Test a restore into a scratch database
- [ ] Review rate-limit events

## Periodic review: Quarterly

- [ ] Review the security audit
- [ ] Rotate the manager password
- [ ] Review dependencies for updates
- [ ] Update this runbook

### Service scenario 1: room request from Aarav

A guest named Aarav with a room booking requested a taxi to the airport.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Aarav on the Bookings page. |
| 2 | Confirm the room 104 or table 6 matches the booking. |
| 3 | Added the request to the dinner seating notes. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 2: both request from Diya

A guest named Diya with a both booking asked for a late check-out.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Diya on the Bookings page. |
| 2 | Confirm the room 202 or table 11 matches the booking. |
| 3 | Explained the policy and offered an alternative. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 3: order request from Vivaan

A guest named Vivaan with a order booking requested a high chair for a child.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Vivaan on the Bookings page. |
| 2 | Confirm the room 205 or table 4 matches the booking. |
| 3 | Checked availability and moved the guest to a suitable room. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 4: dinner request from Ananya

A guest named Ananya with a dinner booking asked for an extra bed.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Ananya on the Bookings page. |
| 2 | Confirm the room 101 or table 9 matches the booking. |
| 3 | Confirmed with the kitchen and updated the order. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 5: room request from Aditya

A guest named Aditya with a room booking requested a wake-up call.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Aditya on the Bookings page. |
| 2 | Confirm the room 104 or table 2 matches the booking. |
| 3 | Confirmed the request and recorded it in the activity log. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 6: both request from Isha

A guest named Isha with a both booking asked for a birthday cake at dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Isha on the Bookings page. |
| 2 | Confirm the room 202 or table 7 matches the booking. |
| 3 | Told the guest the request will be handled at check-in. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 7: order request from Kabir

A guest named Kabir with a order booking requested a quiet room away from the lift.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Kabir on the Bookings page. |
| 2 | Confirm the room 205 or table 12 matches the booking. |
| 3 | Arranged the request and informed the front desk. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 8: dinner request from Meera

A guest named Meera with a dinner booking asked for a room on a lower floor.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Meera on the Bookings page. |
| 2 | Confirm the room 101 or table 5 matches the booking. |
| 3 | Confirmed the request and noted it on the booking. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 9: room request from Rohan

A guest named Rohan with a room booking requested a vegetarian dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Rohan on the Bookings page. |
| 2 | Confirm the room 104 or table 10 matches the booking. |
| 3 | Added the request to the dinner seating notes. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 10: both request from Saanvi

A guest named Saanvi with a both booking asked for the bill to be split.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Saanvi on the Bookings page. |
| 2 | Confirm the room 202 or table 3 matches the booking. |
| 3 | Explained the policy and offered an alternative. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 11: order request from Arjun

A guest named Arjun with a order booking requested a table near the window.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Arjun on the Bookings page. |
| 2 | Confirm the room 205 or table 8 matches the booking. |
| 3 | Checked availability and moved the guest to a suitable room. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 12: dinner request from Kavya

A guest named Kavya with a dinner booking asked for an early check-in.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Kavya on the Bookings page. |
| 2 | Confirm the room 101 or table 1 matches the booking. |
| 3 | Confirmed with the kitchen and updated the order. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 13: room request from Dev

A guest named Dev with a room booking requested a taxi to the airport.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Dev on the Bookings page. |
| 2 | Confirm the room 104 or table 6 matches the booking. |
| 3 | Confirmed the request and recorded it in the activity log. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 14: both request from Nisha

A guest named Nisha with a both booking asked for a late check-out.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Nisha on the Bookings page. |
| 2 | Confirm the room 202 or table 11 matches the booking. |
| 3 | Told the guest the request will be handled at check-in. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 15: order request from Rahul

A guest named Rahul with a order booking requested a high chair for a child.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Rahul on the Bookings page. |
| 2 | Confirm the room 205 or table 4 matches the booking. |
| 3 | Arranged the request and informed the front desk. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 16: dinner request from Priya

A guest named Priya with a dinner booking asked for an extra bed.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Priya on the Bookings page. |
| 2 | Confirm the room 101 or table 9 matches the booking. |
| 3 | Confirmed the request and noted it on the booking. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 17: room request from Karan

A guest named Karan with a room booking requested a wake-up call.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Karan on the Bookings page. |
| 2 | Confirm the room 104 or table 2 matches the booking. |
| 3 | Added the request to the dinner seating notes. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 18: both request from Sneha

A guest named Sneha with a both booking asked for a birthday cake at dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Sneha on the Bookings page. |
| 2 | Confirm the room 202 or table 7 matches the booking. |
| 3 | Explained the policy and offered an alternative. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 19: order request from Vikram

A guest named Vikram with a order booking requested a quiet room away from the lift.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Vikram on the Bookings page. |
| 2 | Confirm the room 205 or table 12 matches the booking. |
| 3 | Checked availability and moved the guest to a suitable room. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 20: dinner request from Pooja

A guest named Pooja with a dinner booking asked for a room on a lower floor.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Pooja on the Bookings page. |
| 2 | Confirm the room 101 or table 5 matches the booking. |
| 3 | Confirmed with the kitchen and updated the order. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 21: room request from Aarav

A guest named Aarav with a room booking requested a vegetarian dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Aarav on the Bookings page. |
| 2 | Confirm the room 104 or table 10 matches the booking. |
| 3 | Confirmed the request and recorded it in the activity log. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 22: both request from Diya

A guest named Diya with a both booking asked for the bill to be split.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Diya on the Bookings page. |
| 2 | Confirm the room 202 or table 3 matches the booking. |
| 3 | Told the guest the request will be handled at check-in. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 23: order request from Vivaan

A guest named Vivaan with a order booking requested a table near the window.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Vivaan on the Bookings page. |
| 2 | Confirm the room 205 or table 8 matches the booking. |
| 3 | Arranged the request and informed the front desk. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 24: dinner request from Ananya

A guest named Ananya with a dinner booking asked for an early check-in.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Ananya on the Bookings page. |
| 2 | Confirm the room 101 or table 1 matches the booking. |
| 3 | Confirmed the request and noted it on the booking. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 25: room request from Aditya

A guest named Aditya with a room booking requested a taxi to the airport.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Aditya on the Bookings page. |
| 2 | Confirm the room 104 or table 6 matches the booking. |
| 3 | Added the request to the dinner seating notes. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 26: both request from Isha

A guest named Isha with a both booking asked for a late check-out.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Isha on the Bookings page. |
| 2 | Confirm the room 202 or table 11 matches the booking. |
| 3 | Explained the policy and offered an alternative. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 27: order request from Kabir

A guest named Kabir with a order booking requested a high chair for a child.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Kabir on the Bookings page. |
| 2 | Confirm the room 205 or table 4 matches the booking. |
| 3 | Checked availability and moved the guest to a suitable room. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 28: dinner request from Meera

A guest named Meera with a dinner booking asked for an extra bed.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Meera on the Bookings page. |
| 2 | Confirm the room 101 or table 9 matches the booking. |
| 3 | Confirmed with the kitchen and updated the order. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 29: room request from Rohan

A guest named Rohan with a room booking requested a wake-up call.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Rohan on the Bookings page. |
| 2 | Confirm the room 104 or table 2 matches the booking. |
| 3 | Confirmed the request and recorded it in the activity log. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 30: both request from Saanvi

A guest named Saanvi with a both booking asked for a birthday cake at dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Saanvi on the Bookings page. |
| 2 | Confirm the room 202 or table 7 matches the booking. |
| 3 | Told the guest the request will be handled at check-in. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 31: order request from Arjun

A guest named Arjun with a order booking requested a quiet room away from the lift.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Arjun on the Bookings page. |
| 2 | Confirm the room 205 or table 12 matches the booking. |
| 3 | Arranged the request and informed the front desk. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 32: dinner request from Kavya

A guest named Kavya with a dinner booking asked for a room on a lower floor.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Kavya on the Bookings page. |
| 2 | Confirm the room 101 or table 5 matches the booking. |
| 3 | Confirmed the request and noted it on the booking. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 33: room request from Dev

A guest named Dev with a room booking requested a vegetarian dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Dev on the Bookings page. |
| 2 | Confirm the room 104 or table 10 matches the booking. |
| 3 | Added the request to the dinner seating notes. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 34: both request from Nisha

A guest named Nisha with a both booking asked for the bill to be split.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Nisha on the Bookings page. |
| 2 | Confirm the room 202 or table 3 matches the booking. |
| 3 | Explained the policy and offered an alternative. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 35: order request from Rahul

A guest named Rahul with a order booking requested a table near the window.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Rahul on the Bookings page. |
| 2 | Confirm the room 205 or table 8 matches the booking. |
| 3 | Checked availability and moved the guest to a suitable room. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 36: dinner request from Priya

A guest named Priya with a dinner booking asked for an early check-in.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Priya on the Bookings page. |
| 2 | Confirm the room 101 or table 1 matches the booking. |
| 3 | Confirmed with the kitchen and updated the order. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 37: room request from Karan

A guest named Karan with a room booking requested a taxi to the airport.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Karan on the Bookings page. |
| 2 | Confirm the room 104 or table 6 matches the booking. |
| 3 | Confirmed the request and recorded it in the activity log. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 38: both request from Sneha

A guest named Sneha with a both booking asked for a late check-out.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Sneha on the Bookings page. |
| 2 | Confirm the room 202 or table 11 matches the booking. |
| 3 | Told the guest the request will be handled at check-in. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 39: order request from Vikram

A guest named Vikram with a order booking requested a high chair for a child.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Vikram on the Bookings page. |
| 2 | Confirm the room 205 or table 4 matches the booking. |
| 3 | Arranged the request and informed the front desk. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 40: dinner request from Pooja

A guest named Pooja with a dinner booking asked for an extra bed.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Pooja on the Bookings page. |
| 2 | Confirm the room 101 or table 9 matches the booking. |
| 3 | Confirmed the request and noted it on the booking. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 41: room request from Aarav

A guest named Aarav with a room booking requested a wake-up call.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Aarav on the Bookings page. |
| 2 | Confirm the room 104 or table 2 matches the booking. |
| 3 | Added the request to the dinner seating notes. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 42: both request from Diya

A guest named Diya with a both booking asked for a birthday cake at dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Diya on the Bookings page. |
| 2 | Confirm the room 202 or table 7 matches the booking. |
| 3 | Explained the policy and offered an alternative. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 43: order request from Vivaan

A guest named Vivaan with a order booking requested a quiet room away from the lift.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Vivaan on the Bookings page. |
| 2 | Confirm the room 205 or table 12 matches the booking. |
| 3 | Checked availability and moved the guest to a suitable room. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 44: dinner request from Ananya

A guest named Ananya with a dinner booking asked for a room on a lower floor.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Ananya on the Bookings page. |
| 2 | Confirm the room 101 or table 5 matches the booking. |
| 3 | Confirmed with the kitchen and updated the order. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 45: room request from Aditya

A guest named Aditya with a room booking requested a vegetarian dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Aditya on the Bookings page. |
| 2 | Confirm the room 104 or table 10 matches the booking. |
| 3 | Confirmed the request and recorded it in the activity log. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 46: both request from Isha

A guest named Isha with a both booking asked for the bill to be split.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Isha on the Bookings page. |
| 2 | Confirm the room 202 or table 3 matches the booking. |
| 3 | Told the guest the request will be handled at check-in. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 47: order request from Kabir

A guest named Kabir with a order booking requested a table near the window.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Kabir on the Bookings page. |
| 2 | Confirm the room 205 or table 8 matches the booking. |
| 3 | Arranged the request and informed the front desk. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 48: dinner request from Meera

A guest named Meera with a dinner booking asked for an early check-in.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Meera on the Bookings page. |
| 2 | Confirm the room 101 or table 1 matches the booking. |
| 3 | Confirmed the request and noted it on the booking. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 49: room request from Rohan

A guest named Rohan with a room booking requested a taxi to the airport.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Rohan on the Bookings page. |
| 2 | Confirm the room 104 or table 6 matches the booking. |
| 3 | Added the request to the dinner seating notes. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 50: both request from Saanvi

A guest named Saanvi with a both booking asked for a late check-out.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Saanvi on the Bookings page. |
| 2 | Confirm the room 202 or table 11 matches the booking. |
| 3 | Explained the policy and offered an alternative. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 51: order request from Arjun

A guest named Arjun with a order booking requested a high chair for a child.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Arjun on the Bookings page. |
| 2 | Confirm the room 205 or table 4 matches the booking. |
| 3 | Checked availability and moved the guest to a suitable room. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 52: dinner request from Kavya

A guest named Kavya with a dinner booking asked for an extra bed.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Kavya on the Bookings page. |
| 2 | Confirm the room 101 or table 9 matches the booking. |
| 3 | Confirmed with the kitchen and updated the order. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 53: room request from Dev

A guest named Dev with a room booking requested a wake-up call.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Dev on the Bookings page. |
| 2 | Confirm the room 104 or table 2 matches the booking. |
| 3 | Confirmed the request and recorded it in the activity log. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 54: both request from Nisha

A guest named Nisha with a both booking asked for a birthday cake at dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Nisha on the Bookings page. |
| 2 | Confirm the room 202 or table 7 matches the booking. |
| 3 | Told the guest the request will be handled at check-in. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 55: order request from Rahul

A guest named Rahul with a order booking requested a quiet room away from the lift.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Rahul on the Bookings page. |
| 2 | Confirm the room 205 or table 12 matches the booking. |
| 3 | Arranged the request and informed the front desk. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 56: dinner request from Priya

A guest named Priya with a dinner booking asked for a room on a lower floor.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Priya on the Bookings page. |
| 2 | Confirm the room 101 or table 5 matches the booking. |
| 3 | Confirmed the request and noted it on the booking. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 57: room request from Karan

A guest named Karan with a room booking requested a vegetarian dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Karan on the Bookings page. |
| 2 | Confirm the room 104 or table 10 matches the booking. |
| 3 | Added the request to the dinner seating notes. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 58: both request from Sneha

A guest named Sneha with a both booking asked for the bill to be split.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Sneha on the Bookings page. |
| 2 | Confirm the room 202 or table 3 matches the booking. |
| 3 | Explained the policy and offered an alternative. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 59: order request from Vikram

A guest named Vikram with a order booking requested a table near the window.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Vikram on the Bookings page. |
| 2 | Confirm the room 205 or table 8 matches the booking. |
| 3 | Checked availability and moved the guest to a suitable room. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 60: dinner request from Pooja

A guest named Pooja with a dinner booking asked for an early check-in.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Pooja on the Bookings page. |
| 2 | Confirm the room 101 or table 1 matches the booking. |
| 3 | Confirmed with the kitchen and updated the order. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 61: room request from Aarav

A guest named Aarav with a room booking requested a taxi to the airport.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Aarav on the Bookings page. |
| 2 | Confirm the room 104 or table 6 matches the booking. |
| 3 | Confirmed the request and recorded it in the activity log. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 62: both request from Diya

A guest named Diya with a both booking asked for a late check-out.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Diya on the Bookings page. |
| 2 | Confirm the room 202 or table 11 matches the booking. |
| 3 | Told the guest the request will be handled at check-in. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 63: order request from Vivaan

A guest named Vivaan with a order booking requested a high chair for a child.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Vivaan on the Bookings page. |
| 2 | Confirm the room 205 or table 4 matches the booking. |
| 3 | Arranged the request and informed the front desk. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 64: dinner request from Ananya

A guest named Ananya with a dinner booking asked for an extra bed.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Ananya on the Bookings page. |
| 2 | Confirm the room 101 or table 9 matches the booking. |
| 3 | Confirmed the request and noted it on the booking. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 65: room request from Aditya

A guest named Aditya with a room booking requested a wake-up call.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Aditya on the Bookings page. |
| 2 | Confirm the room 104 or table 2 matches the booking. |
| 3 | Added the request to the dinner seating notes. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 66: both request from Isha

A guest named Isha with a both booking asked for a birthday cake at dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Isha on the Bookings page. |
| 2 | Confirm the room 202 or table 7 matches the booking. |
| 3 | Explained the policy and offered an alternative. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 67: order request from Kabir

A guest named Kabir with a order booking requested a quiet room away from the lift.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Kabir on the Bookings page. |
| 2 | Confirm the room 205 or table 12 matches the booking. |
| 3 | Checked availability and moved the guest to a suitable room. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 68: dinner request from Meera

A guest named Meera with a dinner booking asked for a room on a lower floor.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Meera on the Bookings page. |
| 2 | Confirm the room 101 or table 5 matches the booking. |
| 3 | Confirmed with the kitchen and updated the order. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 69: room request from Rohan

A guest named Rohan with a room booking requested a vegetarian dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Rohan on the Bookings page. |
| 2 | Confirm the room 104 or table 10 matches the booking. |
| 3 | Confirmed the request and recorded it in the activity log. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 70: both request from Saanvi

A guest named Saanvi with a both booking asked for the bill to be split.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Saanvi on the Bookings page. |
| 2 | Confirm the room 202 or table 3 matches the booking. |
| 3 | Told the guest the request will be handled at check-in. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 71: order request from Arjun

A guest named Arjun with a order booking requested a table near the window.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Arjun on the Bookings page. |
| 2 | Confirm the room 205 or table 8 matches the booking. |
| 3 | Arranged the request and informed the front desk. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 72: dinner request from Kavya

A guest named Kavya with a dinner booking asked for an early check-in.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Kavya on the Bookings page. |
| 2 | Confirm the room 101 or table 1 matches the booking. |
| 3 | Confirmed the request and noted it on the booking. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 73: room request from Dev

A guest named Dev with a room booking requested a taxi to the airport.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Dev on the Bookings page. |
| 2 | Confirm the room 104 or table 6 matches the booking. |
| 3 | Added the request to the dinner seating notes. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 74: both request from Nisha

A guest named Nisha with a both booking asked for a late check-out.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Nisha on the Bookings page. |
| 2 | Confirm the room 202 or table 11 matches the booking. |
| 3 | Explained the policy and offered an alternative. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 75: order request from Rahul

A guest named Rahul with a order booking requested a high chair for a child.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Rahul on the Bookings page. |
| 2 | Confirm the room 205 or table 4 matches the booking. |
| 3 | Checked availability and moved the guest to a suitable room. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 76: dinner request from Priya

A guest named Priya with a dinner booking asked for an extra bed.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Priya on the Bookings page. |
| 2 | Confirm the room 101 or table 9 matches the booking. |
| 3 | Confirmed with the kitchen and updated the order. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 77: room request from Karan

A guest named Karan with a room booking requested a wake-up call.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Karan on the Bookings page. |
| 2 | Confirm the room 104 or table 2 matches the booking. |
| 3 | Confirmed the request and recorded it in the activity log. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 78: both request from Sneha

A guest named Sneha with a both booking asked for a birthday cake at dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Sneha on the Bookings page. |
| 2 | Confirm the room 202 or table 7 matches the booking. |
| 3 | Told the guest the request will be handled at check-in. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 79: order request from Vikram

A guest named Vikram with a order booking requested a quiet room away from the lift.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Vikram on the Bookings page. |
| 2 | Confirm the room 205 or table 12 matches the booking. |
| 3 | Arranged the request and informed the front desk. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 80: dinner request from Pooja

A guest named Pooja with a dinner booking asked for a room on a lower floor.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Pooja on the Bookings page. |
| 2 | Confirm the room 101 or table 5 matches the booking. |
| 3 | Confirmed the request and noted it on the booking. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 81: room request from Aarav

A guest named Aarav with a room booking requested a vegetarian dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Aarav on the Bookings page. |
| 2 | Confirm the room 104 or table 10 matches the booking. |
| 3 | Added the request to the dinner seating notes. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 82: both request from Diya

A guest named Diya with a both booking asked for the bill to be split.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Diya on the Bookings page. |
| 2 | Confirm the room 202 or table 3 matches the booking. |
| 3 | Explained the policy and offered an alternative. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 83: order request from Vivaan

A guest named Vivaan with a order booking requested a table near the window.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Vivaan on the Bookings page. |
| 2 | Confirm the room 205 or table 8 matches the booking. |
| 3 | Checked availability and moved the guest to a suitable room. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 84: dinner request from Ananya

A guest named Ananya with a dinner booking asked for an early check-in.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Ananya on the Bookings page. |
| 2 | Confirm the room 101 or table 1 matches the booking. |
| 3 | Confirmed with the kitchen and updated the order. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 85: room request from Aditya

A guest named Aditya with a room booking requested a taxi to the airport.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Aditya on the Bookings page. |
| 2 | Confirm the room 104 or table 6 matches the booking. |
| 3 | Confirmed the request and recorded it in the activity log. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 86: both request from Isha

A guest named Isha with a both booking asked for a late check-out.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Isha on the Bookings page. |
| 2 | Confirm the room 202 or table 11 matches the booking. |
| 3 | Told the guest the request will be handled at check-in. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 87: order request from Kabir

A guest named Kabir with a order booking requested a high chair for a child.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Kabir on the Bookings page. |
| 2 | Confirm the room 205 or table 4 matches the booking. |
| 3 | Arranged the request and informed the front desk. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 88: dinner request from Meera

A guest named Meera with a dinner booking asked for an extra bed.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Meera on the Bookings page. |
| 2 | Confirm the room 101 or table 9 matches the booking. |
| 3 | Confirmed the request and noted it on the booking. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 89: room request from Rohan

A guest named Rohan with a room booking requested a wake-up call.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Rohan on the Bookings page. |
| 2 | Confirm the room 104 or table 2 matches the booking. |
| 3 | Added the request to the dinner seating notes. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 90: both request from Saanvi

A guest named Saanvi with a both booking asked for a birthday cake at dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Saanvi on the Bookings page. |
| 2 | Confirm the room 202 or table 7 matches the booking. |
| 3 | Explained the policy and offered an alternative. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 91: order request from Arjun

A guest named Arjun with a order booking requested a quiet room away from the lift.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Arjun on the Bookings page. |
| 2 | Confirm the room 205 or table 12 matches the booking. |
| 3 | Checked availability and moved the guest to a suitable room. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 92: dinner request from Kavya

A guest named Kavya with a dinner booking asked for a room on a lower floor.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Kavya on the Bookings page. |
| 2 | Confirm the room 101 or table 5 matches the booking. |
| 3 | Confirmed with the kitchen and updated the order. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 93: room request from Dev

A guest named Dev with a room booking requested a vegetarian dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Dev on the Bookings page. |
| 2 | Confirm the room 104 or table 10 matches the booking. |
| 3 | Confirmed the request and recorded it in the activity log. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 94: both request from Nisha

A guest named Nisha with a both booking asked for the bill to be split.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Nisha on the Bookings page. |
| 2 | Confirm the room 202 or table 3 matches the booking. |
| 3 | Told the guest the request will be handled at check-in. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 95: order request from Rahul

A guest named Rahul with a order booking requested a table near the window.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Rahul on the Bookings page. |
| 2 | Confirm the room 205 or table 8 matches the booking. |
| 3 | Arranged the request and informed the front desk. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 96: dinner request from Priya

A guest named Priya with a dinner booking asked for an early check-in.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Priya on the Bookings page. |
| 2 | Confirm the room 101 or table 1 matches the booking. |
| 3 | Confirmed the request and noted it on the booking. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 97: room request from Karan

A guest named Karan with a room booking requested a taxi to the airport.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Karan on the Bookings page. |
| 2 | Confirm the room 104 or table 6 matches the booking. |
| 3 | Added the request to the dinner seating notes. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 98: both request from Sneha

A guest named Sneha with a both booking asked for a late check-out.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Sneha on the Bookings page. |
| 2 | Confirm the room 202 or table 11 matches the booking. |
| 3 | Explained the policy and offered an alternative. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 99: order request from Vikram

A guest named Vikram with a order booking requested a high chair for a child.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Vikram on the Bookings page. |
| 2 | Confirm the room 205 or table 4 matches the booking. |
| 3 | Checked availability and moved the guest to a suitable room. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 100: dinner request from Pooja

A guest named Pooja with a dinner booking asked for an extra bed.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Pooja on the Bookings page. |
| 2 | Confirm the room 101 or table 9 matches the booking. |
| 3 | Confirmed with the kitchen and updated the order. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 101: room request from Aarav

A guest named Aarav with a room booking requested a wake-up call.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Aarav on the Bookings page. |
| 2 | Confirm the room 104 or table 2 matches the booking. |
| 3 | Confirmed the request and recorded it in the activity log. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 102: both request from Diya

A guest named Diya with a both booking asked for a birthday cake at dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Diya on the Bookings page. |
| 2 | Confirm the room 202 or table 7 matches the booking. |
| 3 | Told the guest the request will be handled at check-in. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 103: order request from Vivaan

A guest named Vivaan with a order booking requested a quiet room away from the lift.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Vivaan on the Bookings page. |
| 2 | Confirm the room 205 or table 12 matches the booking. |
| 3 | Arranged the request and informed the front desk. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 104: dinner request from Ananya

A guest named Ananya with a dinner booking asked for a room on a lower floor.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Ananya on the Bookings page. |
| 2 | Confirm the room 101 or table 5 matches the booking. |
| 3 | Confirmed the request and noted it on the booking. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 105: room request from Aditya

A guest named Aditya with a room booking requested a vegetarian dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Aditya on the Bookings page. |
| 2 | Confirm the room 104 or table 10 matches the booking. |
| 3 | Added the request to the dinner seating notes. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 106: both request from Isha

A guest named Isha with a both booking asked for the bill to be split.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Isha on the Bookings page. |
| 2 | Confirm the room 202 or table 3 matches the booking. |
| 3 | Explained the policy and offered an alternative. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 107: order request from Kabir

A guest named Kabir with a order booking requested a table near the window.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Kabir on the Bookings page. |
| 2 | Confirm the room 205 or table 8 matches the booking. |
| 3 | Checked availability and moved the guest to a suitable room. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 108: dinner request from Meera

A guest named Meera with a dinner booking asked for an early check-in.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Meera on the Bookings page. |
| 2 | Confirm the room 101 or table 1 matches the booking. |
| 3 | Confirmed with the kitchen and updated the order. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 109: room request from Rohan

A guest named Rohan with a room booking requested a taxi to the airport.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Rohan on the Bookings page. |
| 2 | Confirm the room 104 or table 6 matches the booking. |
| 3 | Confirmed the request and recorded it in the activity log. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 110: both request from Saanvi

A guest named Saanvi with a both booking asked for a late check-out.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Saanvi on the Bookings page. |
| 2 | Confirm the room 202 or table 11 matches the booking. |
| 3 | Told the guest the request will be handled at check-in. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 111: order request from Arjun

A guest named Arjun with a order booking requested a high chair for a child.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Arjun on the Bookings page. |
| 2 | Confirm the room 205 or table 4 matches the booking. |
| 3 | Arranged the request and informed the front desk. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 112: dinner request from Kavya

A guest named Kavya with a dinner booking asked for an extra bed.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Kavya on the Bookings page. |
| 2 | Confirm the room 101 or table 9 matches the booking. |
| 3 | Confirmed the request and noted it on the booking. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 113: room request from Dev

A guest named Dev with a room booking requested a wake-up call.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Dev on the Bookings page. |
| 2 | Confirm the room 104 or table 2 matches the booking. |
| 3 | Added the request to the dinner seating notes. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 114: both request from Nisha

A guest named Nisha with a both booking asked for a birthday cake at dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Nisha on the Bookings page. |
| 2 | Confirm the room 202 or table 7 matches the booking. |
| 3 | Explained the policy and offered an alternative. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 115: order request from Rahul

A guest named Rahul with a order booking requested a quiet room away from the lift.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Rahul on the Bookings page. |
| 2 | Confirm the room 205 or table 12 matches the booking. |
| 3 | Checked availability and moved the guest to a suitable room. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 116: dinner request from Priya

A guest named Priya with a dinner booking asked for a room on a lower floor.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Priya on the Bookings page. |
| 2 | Confirm the room 101 or table 5 matches the booking. |
| 3 | Confirmed with the kitchen and updated the order. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 117: room request from Karan

A guest named Karan with a room booking requested a vegetarian dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Karan on the Bookings page. |
| 2 | Confirm the room 104 or table 10 matches the booking. |
| 3 | Confirmed the request and recorded it in the activity log. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 118: both request from Sneha

A guest named Sneha with a both booking asked for the bill to be split.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Sneha on the Bookings page. |
| 2 | Confirm the room 202 or table 3 matches the booking. |
| 3 | Told the guest the request will be handled at check-in. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 119: order request from Vikram

A guest named Vikram with a order booking requested a table near the window.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Vikram on the Bookings page. |
| 2 | Confirm the room 205 or table 8 matches the booking. |
| 3 | Arranged the request and informed the front desk. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 120: dinner request from Pooja

A guest named Pooja with a dinner booking asked for an early check-in.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Pooja on the Bookings page. |
| 2 | Confirm the room 101 or table 1 matches the booking. |
| 3 | Confirmed the request and noted it on the booking. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 121: room request from Aarav

A guest named Aarav with a room booking requested a taxi to the airport.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Aarav on the Bookings page. |
| 2 | Confirm the room 104 or table 6 matches the booking. |
| 3 | Added the request to the dinner seating notes. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 122: both request from Diya

A guest named Diya with a both booking asked for a late check-out.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Diya on the Bookings page. |
| 2 | Confirm the room 202 or table 11 matches the booking. |
| 3 | Explained the policy and offered an alternative. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 123: order request from Vivaan

A guest named Vivaan with a order booking requested a high chair for a child.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Vivaan on the Bookings page. |
| 2 | Confirm the room 205 or table 4 matches the booking. |
| 3 | Checked availability and moved the guest to a suitable room. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 124: dinner request from Ananya

A guest named Ananya with a dinner booking asked for an extra bed.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Ananya on the Bookings page. |
| 2 | Confirm the room 101 or table 9 matches the booking. |
| 3 | Confirmed with the kitchen and updated the order. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 125: room request from Aditya

A guest named Aditya with a room booking requested a wake-up call.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Aditya on the Bookings page. |
| 2 | Confirm the room 104 or table 2 matches the booking. |
| 3 | Confirmed the request and recorded it in the activity log. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 126: both request from Isha

A guest named Isha with a both booking asked for a birthday cake at dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Isha on the Bookings page. |
| 2 | Confirm the room 202 or table 7 matches the booking. |
| 3 | Told the guest the request will be handled at check-in. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 127: order request from Kabir

A guest named Kabir with a order booking requested a quiet room away from the lift.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Kabir on the Bookings page. |
| 2 | Confirm the room 205 or table 12 matches the booking. |
| 3 | Arranged the request and informed the front desk. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 128: dinner request from Meera

A guest named Meera with a dinner booking asked for a room on a lower floor.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Meera on the Bookings page. |
| 2 | Confirm the room 101 or table 5 matches the booking. |
| 3 | Confirmed the request and noted it on the booking. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 129: room request from Rohan

A guest named Rohan with a room booking requested a vegetarian dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Rohan on the Bookings page. |
| 2 | Confirm the room 104 or table 10 matches the booking. |
| 3 | Added the request to the dinner seating notes. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 130: both request from Saanvi

A guest named Saanvi with a both booking asked for the bill to be split.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Saanvi on the Bookings page. |
| 2 | Confirm the room 202 or table 3 matches the booking. |
| 3 | Explained the policy and offered an alternative. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 131: order request from Arjun

A guest named Arjun with a order booking requested a table near the window.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Arjun on the Bookings page. |
| 2 | Confirm the room 205 or table 8 matches the booking. |
| 3 | Checked availability and moved the guest to a suitable room. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 132: dinner request from Kavya

A guest named Kavya with a dinner booking asked for an early check-in.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Kavya on the Bookings page. |
| 2 | Confirm the room 101 or table 1 matches the booking. |
| 3 | Confirmed with the kitchen and updated the order. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 133: room request from Dev

A guest named Dev with a room booking requested a taxi to the airport.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Dev on the Bookings page. |
| 2 | Confirm the room 104 or table 6 matches the booking. |
| 3 | Confirmed the request and recorded it in the activity log. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 134: both request from Nisha

A guest named Nisha with a both booking asked for a late check-out.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Nisha on the Bookings page. |
| 2 | Confirm the room 202 or table 11 matches the booking. |
| 3 | Told the guest the request will be handled at check-in. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 135: order request from Rahul

A guest named Rahul with a order booking requested a high chair for a child.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Rahul on the Bookings page. |
| 2 | Confirm the room 205 or table 4 matches the booking. |
| 3 | Arranged the request and informed the front desk. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 136: dinner request from Priya

A guest named Priya with a dinner booking asked for an extra bed.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Priya on the Bookings page. |
| 2 | Confirm the room 101 or table 9 matches the booking. |
| 3 | Confirmed the request and noted it on the booking. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 137: room request from Karan

A guest named Karan with a room booking requested a wake-up call.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Karan on the Bookings page. |
| 2 | Confirm the room 104 or table 2 matches the booking. |
| 3 | Added the request to the dinner seating notes. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 138: both request from Sneha

A guest named Sneha with a both booking asked for a birthday cake at dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Sneha on the Bookings page. |
| 2 | Confirm the room 202 or table 7 matches the booking. |
| 3 | Explained the policy and offered an alternative. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 139: order request from Vikram

A guest named Vikram with a order booking requested a quiet room away from the lift.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Vikram on the Bookings page. |
| 2 | Confirm the room 205 or table 12 matches the booking. |
| 3 | Checked availability and moved the guest to a suitable room. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 140: dinner request from Pooja

A guest named Pooja with a dinner booking asked for a room on a lower floor.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Pooja on the Bookings page. |
| 2 | Confirm the room 101 or table 5 matches the booking. |
| 3 | Confirmed with the kitchen and updated the order. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 141: room request from Aarav

A guest named Aarav with a room booking requested a vegetarian dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Aarav on the Bookings page. |
| 2 | Confirm the room 104 or table 10 matches the booking. |
| 3 | Confirmed the request and recorded it in the activity log. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 142: both request from Diya

A guest named Diya with a both booking asked for the bill to be split.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Diya on the Bookings page. |
| 2 | Confirm the room 202 or table 3 matches the booking. |
| 3 | Told the guest the request will be handled at check-in. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 143: order request from Vivaan

A guest named Vivaan with a order booking requested a table near the window.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Vivaan on the Bookings page. |
| 2 | Confirm the room 205 or table 8 matches the booking. |
| 3 | Arranged the request and informed the front desk. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 144: dinner request from Ananya

A guest named Ananya with a dinner booking asked for an early check-in.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Ananya on the Bookings page. |
| 2 | Confirm the room 101 or table 1 matches the booking. |
| 3 | Confirmed the request and noted it on the booking. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 145: room request from Aditya

A guest named Aditya with a room booking requested a taxi to the airport.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Aditya on the Bookings page. |
| 2 | Confirm the room 104 or table 6 matches the booking. |
| 3 | Added the request to the dinner seating notes. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 146: both request from Isha

A guest named Isha with a both booking asked for a late check-out.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Isha on the Bookings page. |
| 2 | Confirm the room 202 or table 11 matches the booking. |
| 3 | Explained the policy and offered an alternative. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 147: order request from Kabir

A guest named Kabir with a order booking requested a high chair for a child.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Kabir on the Bookings page. |
| 2 | Confirm the room 205 or table 4 matches the booking. |
| 3 | Checked availability and moved the guest to a suitable room. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 148: dinner request from Meera

A guest named Meera with a dinner booking asked for an extra bed.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Meera on the Bookings page. |
| 2 | Confirm the room 101 or table 9 matches the booking. |
| 3 | Confirmed with the kitchen and updated the order. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 149: room request from Rohan

A guest named Rohan with a room booking requested a wake-up call.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Rohan on the Bookings page. |
| 2 | Confirm the room 104 or table 2 matches the booking. |
| 3 | Confirmed the request and recorded it in the activity log. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 150: both request from Saanvi

A guest named Saanvi with a both booking asked for a birthday cake at dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Saanvi on the Bookings page. |
| 2 | Confirm the room 202 or table 7 matches the booking. |
| 3 | Told the guest the request will be handled at check-in. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 151: order request from Arjun

A guest named Arjun with a order booking requested a quiet room away from the lift.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Arjun on the Bookings page. |
| 2 | Confirm the room 205 or table 12 matches the booking. |
| 3 | Arranged the request and informed the front desk. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 152: dinner request from Kavya

A guest named Kavya with a dinner booking asked for a room on a lower floor.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Kavya on the Bookings page. |
| 2 | Confirm the room 101 or table 5 matches the booking. |
| 3 | Confirmed the request and noted it on the booking. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 153: room request from Dev

A guest named Dev with a room booking requested a vegetarian dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Dev on the Bookings page. |
| 2 | Confirm the room 104 or table 10 matches the booking. |
| 3 | Added the request to the dinner seating notes. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 154: both request from Nisha

A guest named Nisha with a both booking asked for the bill to be split.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Nisha on the Bookings page. |
| 2 | Confirm the room 202 or table 3 matches the booking. |
| 3 | Explained the policy and offered an alternative. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 155: order request from Rahul

A guest named Rahul with a order booking requested a table near the window.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Rahul on the Bookings page. |
| 2 | Confirm the room 205 or table 8 matches the booking. |
| 3 | Checked availability and moved the guest to a suitable room. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 156: dinner request from Priya

A guest named Priya with a dinner booking asked for an early check-in.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Priya on the Bookings page. |
| 2 | Confirm the room 101 or table 1 matches the booking. |
| 3 | Confirmed with the kitchen and updated the order. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 157: room request from Karan

A guest named Karan with a room booking requested a taxi to the airport.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Karan on the Bookings page. |
| 2 | Confirm the room 104 or table 6 matches the booking. |
| 3 | Confirmed the request and recorded it in the activity log. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 158: both request from Sneha

A guest named Sneha with a both booking asked for a late check-out.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Sneha on the Bookings page. |
| 2 | Confirm the room 202 or table 11 matches the booking. |
| 3 | Told the guest the request will be handled at check-in. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 159: order request from Vikram

A guest named Vikram with a order booking requested a high chair for a child.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Vikram on the Bookings page. |
| 2 | Confirm the room 205 or table 4 matches the booking. |
| 3 | Arranged the request and informed the front desk. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 160: dinner request from Pooja

A guest named Pooja with a dinner booking asked for an extra bed.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Pooja on the Bookings page. |
| 2 | Confirm the room 101 or table 9 matches the booking. |
| 3 | Confirmed the request and noted it on the booking. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 161: room request from Aarav

A guest named Aarav with a room booking requested a wake-up call.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Aarav on the Bookings page. |
| 2 | Confirm the room 104 or table 2 matches the booking. |
| 3 | Added the request to the dinner seating notes. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 162: both request from Diya

A guest named Diya with a both booking asked for a birthday cake at dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Diya on the Bookings page. |
| 2 | Confirm the room 202 or table 7 matches the booking. |
| 3 | Explained the policy and offered an alternative. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 163: order request from Vivaan

A guest named Vivaan with a order booking requested a quiet room away from the lift.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Vivaan on the Bookings page. |
| 2 | Confirm the room 205 or table 12 matches the booking. |
| 3 | Checked availability and moved the guest to a suitable room. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 164: dinner request from Ananya

A guest named Ananya with a dinner booking asked for a room on a lower floor.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Ananya on the Bookings page. |
| 2 | Confirm the room 101 or table 5 matches the booking. |
| 3 | Confirmed with the kitchen and updated the order. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 165: room request from Aditya

A guest named Aditya with a room booking requested a vegetarian dinner.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Aditya on the Bookings page. |
| 2 | Confirm the room 104 or table 10 matches the booking. |
| 3 | Confirmed the request and recorded it in the activity log. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 166: both request from Isha

A guest named Isha with a both booking asked for the bill to be split.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Isha on the Bookings page. |
| 2 | Confirm the room 202 or table 3 matches the booking. |
| 3 | Told the guest the request will be handled at check-in. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 167: order request from Kabir

A guest named Kabir with a order booking requested a table near the window.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Kabir on the Bookings page. |
| 2 | Confirm the room 205 or table 8 matches the booking. |
| 3 | Arranged the request and informed the front desk. |
| 4 | Confirm the change appears in the activity log. |

### Service scenario 168: dinner request from Meera

A guest named Meera with a dinner booking asked for an early check-in.

| Step | Action |
| --- | --- |
| 1 | Find the booking for Meera on the Bookings page. |
| 2 | Confirm the room 101 or table 1 matches the booking. |
| 3 | Confirmed the request and noted it on the booking. |
| 4 | Confirm the change appears in the activity log. |

