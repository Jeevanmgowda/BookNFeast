# BookNFeast API reference

Every route below is served from the same origin as the frontend. Except for `/api/health`, `/api/ready`, `/api/capabilities` and `/api/public`, every call needs the `X-BNF: 1` header and a signed-in session cookie (`bnf`).

Responses are JSON. Errors use `{ "error": "message" }` with the HTTP status shown. Unexpected server errors (5xx) also carry `requestId`, the same value as the `X-Request-Id` response header, which every API response has; search the logs for it.

## Public

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/health` | none | Liveness, no database call. `{ ok: true, service: "booknfeast" }`; 503 with `ok: false` when a setting is malformed |
| GET | `/api/ready` | none | Readiness for uptime monitors: `{ ready, database: "up" \| "down", schema, branch: { id, source }, ms, stage }`. `branch.id` is a one-way hash of the connected Neon branch (`source: "neon-timeline"`) or, off Neon, of the cluster (`"system-identifier"`); preview and production must differ. 503 when the database is down or not initialized. No data |
| GET | `/api/capabilities` | none | `{ database, cloud, setup, features }` — whether Postgres and Groq are configured, whether setup is still needed, and the feature flags |
| GET | `/api/public` | none | `{ features: { signup, guestOrdering }, rooms, menu }`: room types (with `from` price) and available menu items. Nothing personal |
| POST | `/api/client-error` | header only | `{ message, source, line, stack, page }` from the browser's error handler; written to the server log. 20 per address per 15 minutes, then `{ ok: false }` |

## Account

| Method | Path | Auth | Body | Description |
|---|---|---|---|---|
| POST | `/api/login` | none | `{ username, password, code? }` or `{ register: true, username, password }` | Sign in or register a guest. 401 on wrong password, 403 on portal mismatch, 429 when throttled, 503 when sign-ups are paused. With two-step sign-in on: 401 `{ twoFactor: true }` until `code` (6-digit code or a recovery code) is sent; a wrong code counts as a failed sign-in |
| POST | `/api/twofactor` | session | `{ action: "setup", current }`, `{ action: "enable", code }` or `{ action: "disable", current, code }` | Two-step sign-in for your own account. `setup` returns `{ secret, uri }`; `enable` returns `{ codes }` (8 recovery codes, shown once) and signs out other devices. 503 when the server has no `BNF_TOTP_KEY`; 429 after 10 failures in 15 minutes |
| POST | `/api/logout` | session | — | Ends every session for the user |
| POST | `/api/password` | session | `{ current, password }` | Changes the password and signs out other devices |
| POST | `/api/account` | session | `{ action: "username", username, current }` or `{ action: "sessions" }` | Rename yourself (needs password) or sign out other devices |
| POST | `/api/staff` | manager | `{ action: "reset" \| "rename" \| "deactivate" \| "activate", userId, ... }` | Manage a staff account. `reset` also turns off the account's two-step sign-in |

## Catalog

| Method | Path | Auth | Body | Description |
|---|---|---|---|---|
| POST | `/api/catalog` | manager (desk: guests only) | `{ collection, ...fields }` | Add a room, table, menu item, guest or staff account. `collection: "starter"` fills empty collections |
| POST | `/api/catalog/edit` | manager (desk: guests only) | `{ collection, id, ...fields }` | Edit a record |
| POST | `/api/catalog/delete` | manager (desk: guests only) | `{ collection, id }` | Delete a record; refused if it has an open booking or bill. Returns `{ ok, undo }` |
| POST | `/api/catalog/restore` | the user who deleted it | `{ undo }` | Undo a delete within 10 minutes: the same record comes back with the same id. 410 when expired or used, 409 when a new record already has its number or name |
| POST | `/api/availability` | manager | `{ collection, id, available }` | Toggle a menu item, room or table in or out of service |

## Booking and orders

| Method | Path | Auth | Body | Description |
|---|---|---|---|---|
| POST | `/api/options` | session | `{ kind, party, checkIn, checkOut }` | Free rooms and dining slots for the dates |
| POST | `/api/preview` | session | booking or order input | Re-checks availability, prices it, stores a draft, returns `{ id, kind, data }` |
| POST | `/api/confirm` | session | `{ id }` | Confirms a draft in a transaction. 409 if availability or price changed |
| POST | `/api/assistant` | session | `{ message }` | Answers from built-in data, or via Groq when configured. 20 questions per user per 15 minutes |

## Reports and history

| Method | Path | Auth | Body | Description |
|---|---|---|---|---|
| GET | `/api/state` | session | — | Everything the current role may see, including the manager report |
| GET | `/api/session` | `X-BNF` header only | — | Same as `/api/state` when signed in; `{ user: null }` with status 200 when not. The guest site calls it on load so signed-out visits log no 401 |
| POST | `/api/history` | manager (desk: bookings) | `{ kind: "bookings" \| "activity", before }` | Older records, newest first, about 50 at a time |
| POST | `/api/export` | manager | `{ kind: "bookings" \| "orders" \| "revenue" }` | Returns `{ filename, csv, rows }` |
| POST | `/api/search` | session | `{ q }` | Role-scoped search across the collections the caller may see |

## Status codes

| Code | Meaning |
|---|---|
| 200 | Success |
| 400 | Bad input, missing `X-BNF` header, or malformed JSON body |
| 401 | Not signed in or session expired |
| 403 | Role not allowed |
| 404 | Record not found |
| 409 | Conflict: availability changed, duplicate record, or draft already used |
| 413 | Request body over 24 KB |
| 429 | Rate limited |
| 503 | Database not ready |
