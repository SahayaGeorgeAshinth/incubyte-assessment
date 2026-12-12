# TicketHive: Event Ticket Booking System

A full-stack ticket booking app built test-first for the Incubyte assessment. Users browse and search
upcoming events, book tickets and cancel their bookings; admins manage events and watch sales on a live
dashboard. Seat inventory is race-safe: concurrent requests can never oversell an event.

[![CI](https://github.com/SahayaGeorgeAshinth/incubyte-assessment/actions/workflows/ci.yml/badge.svg)](https://github.com/SahayaGeorgeAshinth/incubyte-assessment/actions/workflows/ci.yml)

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
  nosniff, frame protection), per-IP rate limiting (strict on login and register to slow brute force), body size
  limit, CHECK constraints in the database, constant-time login errors, non-root Docker image.
- **Interactive API docs** at `/api/docs`, generated from an OpenAPI 3 document that a test validates and keeps in
  sync with every route.
- **Thorough edge cases**: duplicate and case-insensitive event codes, whole-number ticket limits, past events,
  owner-only and once-only cancellation, inverted search ranges, LIKE wildcard escaping, demoted admins losing
  access immediately, and more. See [backend/README.md](backend/README.md#business-rules-and-edge-cases-covered).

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
cd backend && createdb booking_test && npm test        # 154 tests, real Postgres
cd frontend && npm test                                 # 118 tests
npm run test:coverage   # backend      /  npm run coverage   # frontend
```

| Package | Tests | Statements | Branches | Functions | Lines |
| --- | --- | --- | --- | --- | --- |
| Backend | 154 | 99.05% | 89.18% | 100% | 99.21% |
| Frontend | 118 | 91.45% | 84.90% | 89.06% | 94.77% |

Full backend test list: [backend/docs/test-report.md](backend/docs/test-report.md). CI runs both suites with
coverage on every push and pull request, writes a coverage table to the run summary, and boots the Docker
Compose stack for a smoke test.

## API

All endpoints are under `/api`. Everything except health, register and login needs `Authorization: Bearer <token>`.
Full reference: Swagger UI at `/api/docs` or [backend/docs/api.md](backend/docs/api.md).

| Method | Path | Who |
| --- | --- | --- |
| POST | `/auth/register`, `/auth/login` | public (rate limited) |
| GET | `/auth/me` | user |
| GET | `/events`, `/events/search`, `/events/:id` | user |
| POST / PUT / DELETE | `/events`, `/events/:id` | admin |
| POST | `/events/:id/add-seats` | admin |
| POST | `/events/:id/book` | user |
| GET | `/bookings/me` | user |
| POST | `/bookings/:id/cancel` | booking owner |
| GET | `/admin/stats` | admin |

Errors are always `{ "error": "message", "details"?: [{ "path", "message" }] }` with 400, 401, 403, 404, 409,
413, 429 or 500.

## Project structure

```
backend/      Express API: modules/<feature>/{schemas,routes,service,dto}, Prisma schema and migrations, tests
frontend/     React SPA: api client, auth, pages, pure business rules in lib/, tests
docs/         README screenshots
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
frontend features (the sales dashboard) follow red/green.

## Screenshots

| | |
| --- | --- |
| ![Events](frontend/docs/screenshots/events-desktop.png) | ![Sales dashboard](docs/screenshots/sales-dashboard-desktop.png) |
| ![Admin](frontend/docs/screenshots/admin-desktop.png) | ![API docs](docs/screenshots/api-docs.png) |
| ![Login](frontend/docs/screenshots/login-desktop.png) | ![Booking on mobile](frontend/docs/screenshots/book-mobile.png) |

## My AI Usage

I used **Claude (Anthropic, model Claude Opus 5.5) through Claude Code** throughout this project. Every commit
that AI helped write carries a `Co-Authored-By: Claude` trailer, and the unedited chat exports are in
[`prompts/`](prompts/).

**How I used it**

- **Reading the brief**: Claude summarised the PDF into a requirements checklist that I used to plan the work.
- **Backend**: I worked with Claude to write the failing tests first for each feature (auth, events, search,
  booking, cancellation), then the implementation, then refactors. I asked it to hunt for edge cases, which led to
  fixes such as LIKE wildcard escaping in search and equal login timing.
- **Frontend**: Claude generated the React pages, API client and pure validation helpers along with their tests,
  against an API contract written by the backend session.
- **Extras**: Claude added the admin sales dashboard (API and page, test-first), concurrency stress tests, Helmet
  and rate limiting, the OpenAPI document, Docker Compose, the CI workflow and this README. Running the stack in
  Docker exposed a real bug: `dotenv` was a dev dependency, so the production image crashed at startup. It is now
  fixed.

**What I did myself**: chose the stack and scope, reviewed the generated code and tests, ran the app end to end,
and decided which suggestions to keep.

**Reflection**: AI made it fast to produce thorough test suites and to think through edge cases I might have
missed, especially concurrency. It worked best when I insisted on tests first, because a failing test made each
generated change easy to verify. I still had to check its output: the Docker run caught a dependency mistake
that the test suite could not.
