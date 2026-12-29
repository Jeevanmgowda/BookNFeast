# BookNFeast

Book a room and a dinner table for the same trip. Both the guest portal and the staff dashboard use the same Express API to check availability, so a booking made at reception affects what guests can reserve online.

[Guest portal](https://booknfeast-9s17.onrender.com/) · [Staff sign-in](https://booknfeast-9s17.onrender.com/admin/) · [Setup](#set-up-the-persistent-server) · [Send feedback](https://github.com/Jeevanmgowda/BookNFeast/issues)

## Explore the booking flow

Browse rooms and menus without signing in. With a guest account, select dates and a dinner time, then review the booking before confirming. Staff accounts have separate tools for arrivals, seating and orders. Use fictional details when reporting a problem.

## Two sites, one server

- **Guest site** at `/`: room types with prices and the menu are public. Guests create an account to search availability, book a room, a dinner table or both, and see their own reservations.
  - A three-slide hero, a sticky header with section links (a menu drawer on phones), and room and dish detail popups.
  - Menu search, category chips, a veg-only filter and veg / non-veg marks.
  - Booking runs in four steps (Search, Select, Review, Confirmed). Free rooms show as photo cards with the total for the stay, and the last step shows a printable confirmation.
- **Staff dashboard** at `/admin`: staff sign in with accounts the manager creates. Each role gets its own dashboard.
  - **Manager:** revenue and occupancy charts, reports, staff, every catalog page, and a setup checklist until the property has rooms, tables and a menu. Reports add popular dishes, weekly cancellations, room and table use and returning guests once there is enough history.
  - **Front desk:** today's arrivals and departures, guests in house, room calendar, check-in and check-out.
  - **Restaurant:** table status, today's seatings, new orders and bill settlement. Tables show Available, Reserved, Occupied or Maintenance, with filter chips; a manager can put a free table into maintenance.
- Guests get **Ask Feast** quick actions (find a room, reserve a table, plan a stay and dinner, explore the menu) and a review card in the chat; nothing is booked until they confirm.
- Staff press **/** for Ask Feast and **Ctrl K** for the Command Center. Try “Book a room and dinner for two tomorrow at 8 pm”, “Check in room 105” or “Weekly revenue”. Every change is shown for review before it is saved.

A new database starts empty. The setup checklist has an **Add standard catalog** button that adds sample rooms by category with photos, tables, a menu with photos, guests and staff, so a fresh install can be shown straight away.

## Set up the persistent server

Use Node.js 22 or 24 and npm. Run `npm --prefix backend ci` from the repository root to install the server dependencies. Run the remaining npm commands from that same directory.

1. Create a free Postgres database. On Vercel, add [Neon from the Vercel Marketplace](https://vercel.com/marketplace/neon) and connect it to the project; it sets DATABASE_URL for you. Elsewhere, any Postgres 14+ works. The app creates the schema booknfeast_live with one JSONB document table per collection. Reserve that name for this installation.
2. Add the settings from backend/.env.example to backend/.env, retaining any legacy settings separately. The app reads DATABASE_URL. Never commit the real file. Set BNF_ADMIN_PASSWORD to a unique password of at least 12 characters for the initial admin.
3. Run `npm run db:init` once from a trusted environment. It builds the tables and indexes and creates the admin account. On Vercel the first request does this automatically. Remove the bootstrap password from the runtime environment after initialization. Keep the database URI available to the server. Initialization does not rotate existing passwords.
4. Run `npm start`. Open [the staff dashboard](http://localhost:3000/admin/) and sign in as **admin** with the initial password. Follow the setup checklist: add rooms, tables, menu items and front desk or restaurant accounts. Then share [the guest site](http://localhost:3000/) with guests.
5. For a hosted instance, configure the same server variables and HTTPS. The Node process and static files must share an origin. Do not serve frontend/index.html directly. Use the root build and start scripts. Run initialization outside the request handler.

Search engines see a title, description, Open Graph tags and Hotel/Restaurant structured data on the guest site. `robots.txt` keeps `/admin` and `/api` out of search, the staff app carries `noindex`, and `sitemap.xml` lists the guest site.

The health route GET /api/health only reports that the process is up. GET /api/capabilities reports whether a database is configured and whether setup is still needed. Every other API call needs the header `X-BNF: 1`, which blocks cross-site requests.

## Cloud and reporting

Use an account on the [Groq Free plan](https://console.groq.com/docs/rate-limits) and put its GROQ_API_KEY in the backend environment only. GROQ_MODEL defaults to openai/gpt-oss-20b. Confirm the plan and model availability in your account. No paid fallback is configured. The app cannot determine the billing plan of a supplied key.

Cloud calls classify a small vocabulary of task words. The backend keeps names, phone numbers, dates, quantities, totals and records out of model inputs. Matching, forecasts, prices, permissions and saving are application logic. Missing keys, failed calls and quota limits use local command matching. This assistant supports specific tasks, not unrestricted conversations.

The property uses Indian Standard Time and INR. Rooms are booked by night for up to 60 nights. Dinner starts on the hour from noon through 9 pm on arrival day. Each seating is one hour. Bills use the existing 5% sample tax and rounded rupees. Verify these property settings before real bookings.

Estimates average the previous four matching weekdays. Room and restaurant estimates need at least 28 active sales days per department within 63 days. Unusual daily sales are flagged beyond 40% of the comparison average after 35 active days. The dashboard checks the last seven complete days against last week's equivalent days. It withholds revenue forecasts if the comparison wins. Small datasets, seasonality, events and missing records can materially affect results. Verify estimates on actual history before operational use.

## Tests and release

```sh
npm test               # unit tests, then integration tests
npm run test:features  # 105 feature checks over the API
npm run test:browser   # integration plus browser tests
npm run test:all       # everything CI runs
npm run audit          # known vulnerabilities in production dependencies
```

These scripts start a throwaway local Postgres and do not call real cloud AI. Browser tests use installed Edge by default. Set BROWSER_CHANNEL=chrome for installed Chrome. Screenshots land under the system temporary directory. Tests cover approval conflicts, repeated confirmations, the setup checklist, the public listing, role permissions, sign-in, capacity, repricing, check-in, checkout, orders, assistant fallback, each staff dashboard and mobile booking on the guest site.

Before public release, check backups and restore procedures, database plan limits, staff roles, provider quotas and request limits. Review the existing legacy data separately before importing anything. Roll back by switching the app deployment and retaining both databases for reconciliation. Never replay uncertain confirmations with a new request ID.

The guest site is frontend/index.html with js/guest.js. The staff dashboard is frontend/admin/index.html with js/admin.js, dashboard.js and cards.js. Both share js/common.js for the API, forms and booking flow. platform.css extends style.css for the newer screens. The backend install step copies Chart.js into the static scripts directory.

## Database reference

[database/queries.sql](database/queries.sql) has SQL joins and reports (bookings with guests and rooms, revenue by month, top dishes) that run directly against the booknfeast_live schema.

## Documentation

- [docs/architecture.md](docs/architecture.md) — system diagram, request flow, collections and security controls.
- [docs/api.md](docs/api.md) — every API route, its auth and body, and the status codes.
- [docs/security-audit.md](docs/security-audit.md) — the security audit and its findings.
- [docs/production-readiness.md](docs/production-readiness.md) — the production-readiness audit, what changed, test results and benchmarks, environment variables and the deployment checklist.
- [docs/operations-runbook.md](docs/operations-runbook.md) — day-to-day operations, backups, rollback, monitoring and incident response.

## Contributing conventions

- **Branches:** `main` is always deployable. Work on `feat/<topic>`, `fix/<topic>` or `docs/<topic>` branches.
- **Pull requests:** every change reaches `main` through a PR that passes the `test` workflow and gets one teammate's review.
- **Commits:** [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `test:`, `docs:`, `chore:`.
- **Tags:** each release on `main` is tagged `vMAJOR.MINOR.PATCH`.
- **Deploys:** production deploys are built from a commit on `main` on GitHub, never from a local folder, so every deploy maps to a commit. Render is linked to this repository: every push to `main` deploys to production automatically. Pull requests do not get a preview, so check them on a local build.
