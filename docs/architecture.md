# BookNFeast architecture

BookNFeast is one Express application that serves two sites from the same origin: the public guest site at `/` and the staff dashboard at `/admin`. The API, the HTML, the CSS and the JavaScript all come from the same Node process.

## System diagram

```mermaid
flowchart TB
    subgraph Browser["Browser"]
        Guest["Guest site<br/>frontend/index.html<br/>js/guest.js"]
        Staff["Staff dashboard<br/>frontend/admin/index.html<br/>js/admin.js · dashboard.js · cards.js"]
        Common["Shared client<br/>js/common.js<br/>API, forms, booking flow"]
        Guest --> Common
        Staff --> Common
    end

    subgraph Server["Express server · backend/server.js"]
        MW["Middleware<br/>CSP · JSON 24kb · X-BNF header<br/>rate limits · session cookie"]
        Auth["Auth routes<br/>/api/login · /logout · /password · /account · /staff"]
        Ops["Operations<br/>operations.js<br/>state · catalog · availability · edit · remove · history"]
        Act["Booking engine<br/>actions.js<br/>options · preview · confirm"]
        Ins["Insights + assistant<br/>insights.js<br/>forecast · anomalies · answer"]
        Exp["CSV export<br/>export.js"]
        Srch["Search<br/>search.js"]
        Static["Static files<br/>frontend/ · assets/"]
    end

    subgraph Data["Postgres (Neon)"]
        Schema["schema booknfeast_live<br/>one JSONB table per collection<br/>users · sessions · rooms · tables · menuItems<br/>bookings · orders · claims · drafts · activity<br/>guests · staff · reservations · loginAttempts"]
    end

    Cloud["Groq API (optional)<br/>intent labels only"]

    Common -->|"fetch /api/* with X-BNF: 1"| MW
    MW --> Auth
    MW --> Ops
    MW --> Act
    MW --> Ins
    MW --> Exp
    MW --> Srch
    MW --> Static
    Auth --> Schema
    Ops --> Schema
    Act --> Schema
    Ins --> Schema
    Exp --> Schema
    Srch --> Schema
    Ins -.->|"allow-listed words"| Cloud
```

## Request flow

1. The browser calls `/api/<route>` with the `X-BNF: 1` header and the `bnf` session cookie.
2. Middleware sets the security headers, caps the JSON body at 24 KB, and rejects a missing `X-BNF` header with 400. The header forces a CORS preflight, so another site cannot send these requests.
3. `/api/login` checks the per-username and per-address failure counters in `loginAttempts`, verifies the password with bcrypt, and stores a hashed session token in `sessions`.
4. Every later route resolves the session from the cookie, then checks the role (`guest`, `desk`, `service`, `manager`) before touching the database.
5. `db.js` translates the small document-style query API into SQL over JSONB documents in the `booknfeast_live` schema. Values are always passed as SQL parameters.

## Booking safety

- `options` lists rooms and dining slots that are free for the requested dates.
- `preview` re-checks availability, prices the stay or order from the database, and stores a draft with a fingerprint. The client never sends prices.
- `confirm` runs in a transaction, recomputes the preview, compares the fingerprint, and only then writes the booking, its claims and the activity entry. A price change or a competing booking between preview and confirm is rejected with 409.

## Collections

| Collection | Key | Purpose |
|---|---|---|
| `users` | `username` | Sign-in accounts and roles |
| `sessions` | `token` | Hashed session tokens with expiry |
| `rooms` | `number` | Room inventory |
| `tables` | `number` | Dining tables |
| `menuItems` | `name` | Dishes and prices |
| `bookings` | `id` | Room stays and dinner reservations |
| `orders` | `id` | Restaurant and room-service bills |
| `claims` | `slot` | One row per held room night or table hour |
| `drafts` | `id` | Pending previews with fingerprints |
| `reservations` | `id` | Dining seatings tied to a booking |
| `activity` | `id` | Audit trail of approved changes |
| `guests` | `id` | Guest records |
| `staff` | `id` | Staff roster linked to `users` |
| `loginAttempts` | `username` | Failure and usage counters in 15-minute windows |

## Security controls

- CSP with `script-src 'self'`, `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` and `Permissions-Policy`.
- Session cookie is `HttpOnly`, `SameSite=Strict`, and `Secure` in production.
- Passwords are bcrypt cost 12, 10–72 characters.
- Failed sign-ins are counted per username + address (5) and per address (30); sign-ups are capped at 10 per address per 15 minutes.
- The assistant is capped at 20 questions per user per 15 minutes and only allow-listed words reach Groq.
- CSV exports prefix cells that start with `= + - @` so a guest name cannot act as a spreadsheet formula.
- Search and history only read collections the caller's role may see.
