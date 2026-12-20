# BookNFeast

BookNFeast serves a hotel and restaurant from the same Express application. The staff workspace and guest portal share reservation checks. The API serves the HTML, CSS and JavaScript from the same origin. Use Node.js 22 or 24 and npm.

## Try the isolated demo

```sh
npm run install:backend
npm run demo
```

Open [the local demo](http://127.0.0.1:3100) and expand **Explore demo** in the sign-in dialog. Choose **Manager**, **Front desk**, **Service** or **Guest**. Sign out to switch roles. The first run unpacks a local Postgres server for your platform. The temporary database is discarded on shutdown. This command deliberately disables cloud calls and does not use your hosted database. The live login and registration forms require the configured server below.

- Open **Reports** for seven days of sales and a week of occupancy, revenue and dish estimates. Kitchen demand expands by day.
- Open **Command Center → Ask Feast** or press **/** to open Ask Feast. Try “Book a room and dinner for two tomorrow at 8 pm”, “Check in room 105”, “Weekly revenue”, “Peak hours” or “Friday food demand”. Review dates, quantities, tables and prices before approving.
- Use **Orders** to open a bill. Select a reserved seating or a walk-in. Confirming the order marks its table occupied. Settling it releases the table.
- The guest portal displays the signed-in guest's own stays and meals. Demo guest sessions start fresh. The staff demo is shared, so enter only fictional data.

## Set up the persistent server

1. Create a free Postgres database. On Vercel, add [Neon from the Vercel Marketplace](https://vercel.com/marketplace/neon) and connect it to the project; it sets DATABASE_URL for you. Elsewhere, any Postgres 14+ works. The app creates two schemas, booknfeast_live and booknfeast_demo, each holding one JSONB document table per collection. Reserve those names for this installation.
2. Add the settings from backend/.env.example to backend/.env, retaining any legacy settings separately. The app reads DATABASE_URL. Never commit the real file. Set BNF_ADMIN_PASSWORD to a unique password of at least 12 characters for the initial admin.
3. Run `npm run db:init` once from a trusted environment. It builds indexes, provisions admin in live and loads samples in demo only. Remove the bootstrap password from the runtime environment after initialization. Keep the database URI available to the server. Initialization does not rotate existing passwords.
4. Run `npm start`. Open [the app](http://localhost:3000). Sign in as **admin** with the initial password. Create rooms, tables, menu items and staff accounts before inviting guests. Guests use **New guest? Create an account**.
5. For a hosted instance, configure the same server variables and HTTPS. The Node process and static files must share an origin. Do not serve frontend/index.html directly. Use the root build and start scripts. Run initialization outside the request handler.

The health route GET /api/health only reports that the process is up. For a database check, send GET /api/live/ready with X-BNF-Mode set to live, or GET /api/demo/ready with X-BNF-Mode set to demo. Both check database connectivity and the room index. Live failures never activate demo data.

## Cloud and reporting

Use an account on the [Groq Free plan](https://console.groq.com/docs/rate-limits) and put its GROQ_API_KEY in the backend environment only. GROQ_MODEL defaults to openai/gpt-oss-20b. Confirm the plan and model availability in your account. No paid fallback is configured. The app cannot determine the billing plan of a supplied key.

Cloud calls classify a small vocabulary of task words. The backend keeps names, phone numbers, dates, quantities, totals and records out of model inputs. Matching, forecasts, prices, permissions and saving are application logic. Missing keys, failed calls and quota limits use local command matching. This assistant supports specific tasks, not unrestricted conversations.

The property uses Indian Standard Time and INR. Rooms are booked by night for up to 60 nights. Dinner starts on the hour from noon through 9 pm on arrival day. Each seating is one hour. Bills use the existing 5% sample tax and rounded rupees. Verify these property settings before real bookings.

Estimates average the previous four matching weekdays. Room and restaurant estimates need at least 28 active sales days per department within 63 days. Unusual daily sales are flagged beyond 40% of the comparison average after 35 active days. The dashboard checks the last seven complete days against last week's equivalent days. It withholds revenue forecasts if the comparison wins. Small datasets, seasonality, events and missing records can materially affect results. Verify estimates on actual history before operational use.

## Tests and release

```sh
npm test
npm run test:browser
```

These scripts start a throwaway local Postgres and do not call real cloud AI. Browser tests use installed Edge by default. Set BROWSER_CHANNEL=chrome for installed Chrome. Screenshots land under the system temporary directory. Tests cover approval conflicts, repeated confirmations, mode isolation, sign-in, capacity, repricing, check-in, checkout, orders, assistant fallback and mobile booking.

Before public release, check backups and restore procedures, database plan limits, staff roles, provider quotas and request limits. The public demo roles share a writable sandbox. Restrict public demo access at deployment if needed. Review the existing legacy data separately before importing anything. Roll back by switching the app deployment and retaining both databases for reconciliation. Never replay uncertain confirmations with a new request ID.

The deployed design uses frontend/css/style.css, home.js and dashboard.js. The original cards are in cards.js. Platform.js connects the screens to the API, and platform.css extends the original styles for new flows. The backend install step copies Chart.js into the static scripts directory.

## Database reference

[database/queries.sql](database/queries.sql) has SQL joins and reports (bookings with guests and rooms, revenue by month, top dishes) that run directly against the live or demo schema.

## Contributing conventions

- **Branches:** `main` is always deployable. Work on `feat/<topic>`, `fix/<topic>` or `docs/<topic>` branches.
- **Pull requests:** every change reaches `main` through a PR that passes the `test` workflow and gets one teammate's review.
- **Commits:** [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `test:`, `docs:`, `chore:`.
- **Tags:** each release on `main` is tagged `vMAJOR.MINOR.PATCH`.
- **Deploys:** production deploys come only from `main` through the Vercel Git integration, never from a local folder, so every deploy maps to a commit.
