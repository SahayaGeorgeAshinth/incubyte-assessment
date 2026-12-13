# TicketHive: Event Ticket Booking System

A full-stack ticket booking app built test-first for the Incubyte assessment. Users browse and search
upcoming events, book tickets and cancel their bookings; admins manage events and watch sales on a live
dashboard. Seat inventory is race-safe: concurrent requests can never oversell an event.

[![CI](https://github.com/SahayaGeorgeAshinth/incubyte-assessment/actions/workflows/ci.yml/badge.svg)](https://github.com/SahayaGeorgeAshinth/incubyte-assessment/actions/workflows/ci.yml)

## Live demo

**https://tickethive-sl09.onrender.com/login**

| Reviewer login | |
| --- | --- |
| Email | `admin@example.com` |
| Password | `examplePassword@123` |

This is an admin account, so it can see both the user screens and the admin screens. Its password is locked
(`PROTECTED_ACCOUNTS`), so the login keeps working for every reviewer.
You can also register a normal user. The demo runs on Render's free plan, which sleeps when idle, so the
first load can take about a minute.

| Layer | Stack |
| --- | --- |
| Backend | Node.js 22, TypeScript, Express 4, Prisma 6, PostgreSQL 16, Zod, JWT, Helmet, express-rate-limit |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS v4, React Router |
| Tests | Jest + Supertest against a real Postgres (backend), Vitest + Testing Library (frontend) |
| Delivery | Docker Compose, GitHub Actions CI with coverage report, OpenAPI 3 + Swagger UI |

## Highlights

- **No overselling, proven under load.** Booking reserves seats with one conditional `UPDATE ... WHERE seats >= n`
  inside a transaction. Stress tests fire dozens of parallel bookings, cancellations and admin seat additions and
  assert that `seats available + confirmed tickets == capacity` and seats never go negative.
- **Admin sales dashboard** (`/admin/stats`): revenue, tickets sold, occupancy and bookings in total and per event,
  with an occupancy meter and sold-out / past badges. Revenue uses the price at booking time.
- **Security**: bcrypt passwords, HS256-only JWTs, role re-checked on every request, Helmet headers (CSP, HSTS,
  nosniff, frame protection), per-IP rate limiting (strict on login, register and the password routes to slow brute force), body size
  limit, CHECK constraints in the database, constant-time login errors, non-root Docker image.
- **Interactive API docs** at `/api/docs`, generated from an OpenAPI 3 document that a test validates and keeps in
  sync with every route.
- **Duplicate-proof booking, password reset, calendar files and attendee exports.** See
  [Advanced features](#advanced-features) below for what each one does and why it is there.
- **Thorough edge cases**: duplicate and case-insensitive event codes, whole-number ticket limits, past events,
  owner-only and once-only cancellation, inverted search ranges, LIKE wildcard escaping, demoted admins losing
  access immediately, and more. See [backend/README.md](backend/README.md#business-rules-and-edge-cases-covered).

## Advanced features

Each of these was built test first (a `test: ... (red)` commit, then `feat: ... (green)`), backend and screens.

### Duplicate-proof booking (Idempotency-Key)

- **What:** `POST /events/:id/book` accepts an optional `Idempotency-Key` header. Sending the same key again
  returns the original booking with `200` and `Idempotent-Replayed: true` instead of booking a second time.
- **Why:** on a slow or flaky connection the user (or the browser) retries, and a lost response used to mean a
  real risk of paying for two bookings.
- **How:** the key is stored on the booking under a unique `(userId, idempotencyKey)` index. Two parallel
  requests with one key race on that index; the loser's transaction rolls back (so its seats are returned) and it
  replays the winner's booking. Reusing a key for a different event or ticket count is a `422`. The booking dialog
  makes one key per request and reuses it when the user presses Confirm again after an error.
- **Why it's useful:** retries become safe, which is the same pattern payment APIs use.

### Forgot password and reset

- **What:** "Forgot password?" on the login screen, `POST /auth/forgot-password` and
  `POST /auth/reset-password`, and a "Choose a new password" screen.
- **Why:** it is the most basic account feature a real product needs.
- **How:** the server makes a random 256-bit token, stores only its SHA-256 hash, and keeps it for 30 minutes.
  A token works once (claimed with a conditional update, so two tabs can't both use it); a newer request voids
  older links; a reset signs out every existing session. The answer is the same `202` whether or not the email
  exists, and the link is sent without waiting, so neither the reply nor its timing reveals who has an account.
  Both routes are rate limited.
- **How the link is delivered:** no email service is connected, so the default `LogResetNotifier` writes the link
  to the server log (`[password-reset] Reset link for ...`). On Render that is the service's Logs tab; locally it is
  the backend terminal. Links point to `APP_URL`, then Render's `RENDER_EXTERNAL_URL`, then the first
  `CORS_ORIGIN`. To send real email, implement the one-method `PasswordResetNotifier` interface.

### Change password and signing out other devices

- **What:** an Account page (`/account`) and `POST /auth/change-password`.
- **Why:** users should be able to change a password they suspect has leaked, and that should lock out whoever
  has it.
- **How:** each user has a `tokenVersion` that is written into their JWT. Changing or resetting the password
  bumps it, so every older token stops working at once; the device that made the change gets a fresh token and
  stays signed in. The current password is required and the new one must differ.

### Per-person ticket cap

- **What:** one person can hold at most 10 confirmed tickets per event, across all their bookings.
- **Why:** it stops one account from buying out an event for resale, which the per-booking limit alone did not.
- **How:** the check runs inside the booking transaction after the seat row is locked, so parallel bookings by
  the same person are serialised and can't jointly pass the cap. Cancelled bookings free up the allowance. The
  `409` message says how many tickets the person already holds.

### Add to calendar (.ics)

- **What:** an "Add to calendar" button on each confirmed booking, served by
  `GET /bookings/:id/calendar.ics`.
- **Why:** people forget events they booked weeks ago; a calendar entry is the reminder they already use.
- **How:** a standards-compliant iCalendar file (RFC 5545): text escaping, line folding at 75 bytes without
  splitting characters, CRLF endings, a stable UID so re-importing updates the same entry, and `STATUS:CANCELLED`
  for cancelled bookings. Events have no end time, so the entry assumes two hours. Only the booking's owner can
  download it.

### Attendee list with CSV export (admin)

- **What:** an "Attendees" button per event in the admin table, showing who has confirmed tickets, with
  "Download CSV". Served by `GET /admin/events/:id/attendees` (`?format=csv` for the file).
- **Why:** organisers need a door list and a way to contact ticket holders.
- **How:** confirmed bookings only, oldest first, with the ticket total. The CSV follows RFC 4180 and neutralises
  cells that start with `=`, `+`, `-`, `@`, tab or carriage return, so a name like `=HYPERLINK(...)` can't run as a
  formula when the file is opened in Excel or Sheets (CSV injection).

### Smaller fixes found while testing

- The event form now uses the server's code rule (3-20 letters, digits or dashes) instead of allowing 32
  characters and underscores that the server then rejected.
- Adding seats can no longer push an event past 1,000,000 seats (the limit create and edit already used), and is
  refused for events that have already started, matching the admin screen.

## Quick start (Docker, one command)

```bash
docker compose up --build
```

| URL | What |
| --- | --- |
| http://localhost:8080 | The web app |
| http://localhost:8080/api/docs | Swagger UI |
| http://localhost:4000/api/health | API directly |

Postgres starts, migrations run and an admin plus 7 sample events are seeded automatically.
Log in as **admin@example.com / Admin12345**, or register a normal user. Override secrets with environment
variables, e.g. `JWT_SECRET=... ADMIN_PASSWORD=... docker compose up --build`.

## Live deploy (Render)

[`render.yaml`](render.yaml) is a Render Blueprint: one free web service that serves both the API and the built
website from a single origin (`STATIC_DIR`), plus a free PostgreSQL database. Migrations and the idempotent seed
run on start, `JWT_SECRET` is generated by Render, and you choose the admin password when you apply it.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/SahayaGeorgeAshinth/incubyte-assessment)

Free instances sleep after about 15 minutes idle, so the first request after a pause takes up to a minute.

## Run without Docker

Prerequisites: Node.js 20+ and PostgreSQL.

```bash
# Backend: http://localhost:4000
cd backend
npm install
cp .env.example .env            # set DATABASE_URL and JWT_SECRET (32+ chars)
npx prisma migrate deploy
npm run db:seed
npm run dev

# Frontend: http://localhost:5173 (in another terminal)
cd frontend
npm install
cp .env.example .env            # VITE_API_URL=http://localhost:4000/api
npm run dev
```

## Tests

```bash
cd backend && createdb booking_test && npm test        # 234 tests, real Postgres
cd frontend && npm test                                 # 139 tests
npm run test:coverage   # backend      /  npm run coverage   # frontend
```

| Package | Tests | Statements | Branches | Functions | Lines |
| --- | --- | --- | --- | --- | --- |
| Backend | 234 | 99.18% | 91.07% | 100% | 99.46% |
| Frontend | 139 | 90.28% | 84.35% | 89.01% | 93.87% |

Full backend test list: [backend/docs/test-report.md](backend/docs/test-report.md). CI runs both suites with
coverage on every push and pull request, writes a coverage table to the run summary, and boots the Docker
Compose stack for a smoke test.

## API

All endpoints are under `/api`. Everything except health, register, login, forgot password and reset password needs
`Authorization: Bearer <token>`.
Full reference: Swagger UI at `/api/docs` or [backend/docs/api.md](backend/docs/api.md).

| Method | Path | Who |
| --- | --- | --- |
| POST | `/auth/register`, `/auth/login` | public (rate limited) |
| POST | `/auth/forgot-password`, `/auth/reset-password` | public (rate limited) |
| POST | `/auth/change-password` | user (rate limited) |
| GET | `/auth/me` | user |
| GET | `/events`, `/events/search`, `/events/:id` | user |
| POST / PUT / DELETE | `/events`, `/events/:id` | admin |
| POST | `/events/:id/add-seats` | admin |
| POST | `/events/:id/book` (optional `Idempotency-Key` header) | user |
| GET | `/bookings/me` | user |
| POST | `/bookings/:id/cancel` | booking owner |
| GET | `/bookings/:id/calendar.ics` | booking owner |
| GET | `/admin/stats` | admin |
| GET | `/admin/events/:id/attendees` (`?format=csv`) | admin |

Errors are always `{ "error": "message", "details"?: [{ "path", "message" }] }` with 400, 401, 403, 404, 409,
413, 422, 429 or 500.

## Project structure

```
backend/      Express API: modules/<feature>/{schemas,routes,service,dto}, Prisma schema and migrations, tests
frontend/     React SPA: api client, auth, pages, pure business rules in lib/, tests
docs/         README screenshots and the prompting playbook
.github/      CI workflow
prompts/      Exported AI chat history (see My AI Usage)
docker-compose.yml
```

Design notes for each side: [backend/README.md](backend/README.md#design) and
[frontend/README.md](frontend/README.md#structure).

## Development process

The backend and the extras were built red, green, refactor: each feature starts with a `test: ... (red)` commit,
followed by a `feat: ... (green)` commit and, where useful, a `refactor:` commit. The commit history shows each
step. The frontend's main features were committed together with their tests rather than strictly test-first; later
frontend features (the sales dashboard and every screen under Advanced features) follow red/green.

## Screenshots

| | |
| --- | --- |
| ![Events](frontend/docs/screenshots/events-desktop.png) | ![Sales dashboard](docs/screenshots/sales-dashboard-desktop.png) |
| ![Admin](frontend/docs/screenshots/admin-desktop.png) | ![API docs](docs/screenshots/api-docs.png) |
| ![Login](frontend/docs/screenshots/login-desktop.png) | ![Booking on mobile](frontend/docs/screenshots/book-mobile.png) |

## My AI Usage

**Tools:** I used only Claude Code (Anthropic's Claude) for development. Every commit it helped with carries a `Co-Authored-By: Claude` trailer, and the unedited chat exports are in [`prompts/`](prompts/). A structured summary of the main prompts, the rules each gave the AI and why, is in [docs/prompting-playbook.md](docs/prompting-playbook.md).

**How I used it**

- I decided on the features, system design, security requirements and development flow, and guided Claude to implement them step by step.
- Each backend feature was built test first: a failing test, then the code to pass it, then a refactor.
- I focused my reviews on the booking logic, security, database consistency and edge cases, to make sure everything worked as expected.

**Why this stack:** I chose Node.js, PostgreSQL and React because they are reliable, scalable and easy to work with, especially for applications that handle many users at the same time.

**Reflection:** I learned how important it is to give AI clear instructions, to test its code properly and never to trust AI-generated code blindly. Next time, I would plan the edge cases earlier.
