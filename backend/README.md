# Event Ticket Booking API

REST API for the Event Ticket Booking System: JWT authentication, admin event management,
search, and race-safe ticket booking and cancellation. Built test-first.

**Stack:** Node.js 22, TypeScript 5, Express 4, Prisma 6, PostgreSQL 16, Zod, Jest + Supertest.

## Run it locally

Prerequisites: Node.js 20+ and a PostgreSQL server.

```bash
cd backend
npm install
cp .env.example .env          # then edit DATABASE_URL and JWT_SECRET (32+ chars)
createdb booking              # or create the database any other way
npx prisma migrate deploy     # creates the tables
npm run db:seed               # admin account + 7 sample events
npm run dev                   # http://localhost:4000
```

Seeded admin: `admin@example.com` / `Admin12345` (override with `ADMIN_EMAIL`, `ADMIN_PASSWORD`).
Everyone who registers through the API is a regular user; there is no way to self-register as admin.

## Tests

```bash
createdb booking_test         # once; connection string lives in .env.test
npm test                      # 366 tests, runs migrations on the test DB first
npm run test:coverage         # coverage report in coverage/
```

Tests run against a real PostgreSQL database (no mocks for persistence), serially, with every
table truncated before each test. The latest run is in [docs/test-report.md](docs/test-report.md).

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Start with reload (tsx watch) |
| `npm run build` / `npm start` | Compile to `dist/` and run it |
| `npm test` / `npm run test:coverage` | Jest suite / with coverage |
| `npm run typecheck` | `tsc --noEmit` over source and tests |
| `npm run format` / `format:check` | Prettier |
| `npm run db:migrate` / `db:deploy` / `db:seed` | Prisma migrations and seed |

## API

Full contract with request and response shapes: [docs/api.md](docs/api.md). All endpoints are under `/api`;
everything except register, login, forgot password, reset password, health and version needs `Authorization: Bearer <token>`.

| Method | Path | Who |
| --- | --- | --- |
| POST | `/auth/register`, `/auth/login` | public |
| POST | `/auth/forgot-password`, `/auth/reset-password` | public |
| POST | `/auth/change-password` | user |
| GET | `/auth/me` | user |
| GET | `/events` (upcoming), `/events/search`, `/events/:id` | user |
| POST / PUT / DELETE | `/events`, `/events/:id` | admin |
| POST | `/events/:id/add-seats` | admin |
| POST | `/events/:id/book` (optional `Idempotency-Key` and `promoCode`) | user |
| GET | `/bookings/me` | user |
| POST | `/bookings/:id/cancel` | booking owner |
| GET | `/bookings/:id/calendar.ics` | booking owner |
| GET | `/admin/stats` (seats sold, revenue, occupancy) | admin |
| GET | `/admin/events/:id/attendees` (`?format=csv`) | admin |
| GET | `/admin/tickets/:bookingId` (one ticket and its event, from the QR link) | admin |
| POST | `/admin/events/:id/check-in` (QR link, booking id or reference) | admin |
| DELETE | `/admin/events/:id/check-in/:bookingId` (undo) | admin |
| POST | `/events/:id/cancel` (organiser cancellation, optional reason) | admin |
| POST / DELETE | `/events/:id/waitlist` (join or leave a sold-out event's waitlist) | user |
| GET | `/waitlist/me` | user |
| POST | `/events/:id/promo-check` (preview a promo code) | user |
| GET / POST | `/admin/promo-codes` | admin |
| POST | `/admin/promo-codes/:id/deactivate` | admin |

Interactive docs: Swagger UI at `/api/docs`, raw OpenAPI 3 at `/api/openapi.json`.

Errors always look like `{ "error": "message", "details"?: [{ "path", "message" }] }` with
400 / 401 / 403 / 404 / 409 / 413 / 422 / 429 / 500.

Rate limits (per IP, configurable): `AUTH_RATE_LIMIT_MAX` login, register and password-route attempts per
`AUTH_RATE_LIMIT_WINDOW_MS` (default 20 per 15 min) and `API_RATE_LIMIT_MAX` per `API_RATE_LIMIT_WINDOW_MS` for
all `/api` routes (default 300 per minute). Set `TRUST_PROXY=1` behind a reverse proxy so the real client IP is used.

## Design

```
src/
  app.ts               composition root: wires services, middleware and routers (dependencies injectable)
  config/env.ts        typed, validated configuration
  errors/HttpError.ts  BadRequest / Unauthorized / Forbidden / NotFound / Conflict
  middleware/          authenticate + requireRole, central error handler
  modules/<feature>/   schemas (Zod) -> routes (HTTP only) -> service (business rules) -> dto (wire format)
prisma/                schema, migrations (with CHECK constraints), seed
tests/                 integration (Supertest + real DB) and unit tests
```

- **Routes stay thin.** They validate input with Zod, call a service and map the result to a DTO.
  Business rules live in services, which depend on interfaces (`PasswordHasher`, `TokenService`) passed in.
- **Booking is atomic.** Seats are reserved with one conditional statement inside a transaction:
  `UPDATE "Event" SET seats = seats - n WHERE id = ? AND seats >= n AND dateTime > now()`.
  If no row changes, the service works out which rule failed (not found, started, sold out, not enough seats)
  and returns a precise 409/404. Concurrent requests can never oversell; a test fires 12 parallel
  bookings at 5 seats and asserts exactly 5 succeed.
- **Cancellation is idempotent-safe.** The status change is conditional on `CONFIRMED`, so of several
  simultaneous cancels only one returns seats.
- **The database guards invariants too.** CHECK constraints forbid negative seats, negative prices and
  bookings with fewer than one ticket.
- **Money is exact.** Prices are `DECIMAL(10,2)`; the booking stores the unit price and total at booking time,
  so later price edits never change what a user paid.

## Business rules and edge cases covered

- Event codes are unique, trimmed and upper-cased, so `rock-1` and `ROCK-1` clash, on create and on update
  (an event may keep its own code).
- Tickets must be an integer from 1 to 10 (per-booking cap) and no more than seats available; strings,
  decimals, null and zero are rejected and seats stay unchanged.
- One person holds at most 10 confirmed tickets per event across all their bookings, checked under the same row
  lock as the seat reservation, so parallel requests can't pass it.
- A repeated booking with the same `Idempotency-Key` returns the first booking instead of booking twice, even
  when the two requests race; the same key for a different request is 422.
- Events that have started cannot be booked, and their bookings cannot be cancelled.
- Seats can't be added to a started event, and adding seats can't take an event past 1,000,000.
- Password reset tokens are random, stored only as hashes, expire after 30 minutes, work once, and are voided by
  a newer request; a reset or password change signs out every older session. Forgot password answers the same
  for unknown emails.
- Calendar files and attendee CSVs escape user text (RFC 5545 and RFC 4180), and the CSV neutralises cells that
  spreadsheets would run as formulas.
- Only the person who made a booking can cancel it (not even an admin), and only once.
- A ticket checks in at the door exactly once, even under simultaneous scans; a repeat scan reports the first
  check-in time. Cancelled bookings, tickets for another event, ambiguous references and scans more than 24 hours
  after the start are refused. A checked-in booking can't be cancelled, and a cancel racing a scan can't both win.
- Upcoming events with confirmed bookings cannot be deleted; otherwise bookings are removed with the event.
- An organiser can cancel an upcoming event once: every confirmed booking is cancelled and its seats released in
  one transaction, a booking racing the cancellation is either included or refused, and guests and waitlisted
  people are told after it commits. A cancelled event can't be edited, booked, given seats or checked into.
- The waitlist only takes people for upcoming, sold-out, uncancelled events who don't already hold 10 tickets;
  joining twice keeps your place, booking takes you off it, and any rise in seats (cancellation, added seats or an
  edit) notifies everyone waiting in join order.
- A promo code use is claimed with one conditional update inside the booking transaction, so a limited code can't
  be over-used under load and a failed booking never spends a use. Codes are refused when unknown, switched off,
  expired, for another event, used up, or when the event has started or been cancelled.
- Events cannot be created in or moved into the past; price 0 (free) and 0 seats are allowed.
- Search: case-insensitive partial name and venue, category, inclusive date range (a date-only `to` covers the
  whole day), inclusive price range, `includePast=true`; blank fields are ignored, `%` and `_` match literally,
  and inverted ranges return 400.
- Auth: emails are normalised, duplicate emails return 409, client-supplied `role` is ignored, login errors
  are identical for unknown email and wrong password (including timing), only HS256 tokens are accepted,
  and the user and role are re-read on every request, so deleted users and demoted admins lose access at once.
