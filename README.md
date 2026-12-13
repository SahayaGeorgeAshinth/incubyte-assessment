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
- **Operations**: every response carries an `X-Request-Id` that also appears in the server's JSON error logs and in
  500 responses, and the server shuts down gracefully on deploys so requests in progress finish.
- **Interactive API docs** at `/api/docs`, generated from an OpenAPI 3 document that a test validates and keeps in
  sync with every route.
- **Organiser cancellation, waitlists, promo codes, QR e-tickets with door check-in, Google Calendar links,
  duplicate-proof booking, password reset, calendar files and attendee exports.** See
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
- **How the link is delivered:** set `BREVO_API_KEY` and `EMAIL_FROM` (a sender address verified in Brevo) and
  reset links, event cancellation notices and waitlist "seats are free" notices are emailed through Brevo's API
  (`backend/src/modules/notifications/email.ts`). Without those settings the `LogResetNotifier` writes the link to
  the server log (`[password-reset] Reset link for ...`; on Render that is the Logs tab), `deliversEmail` is
  `false`, and the forgot-password answer says `emailDelivery: false` with a plain "no reset link will arrive"
  message, so the site never promises an email it can't send. Setting only one of the two stops the server at
  startup. Links point to `APP_URL`, then Render's `RENDER_EXTERNAL_URL`, then the first `CORS_ORIGIN`.
- **Checking delivery:** a reset email is sent in the background, so a refusal only reaches the server log. The
  Sales dashboard's "Send test email" (`POST /api/admin/email-check`) sends one test email and shows Brevo's own
  reason when it refuses, such as an unknown key or a blocked IP address.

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

### Add to Google Calendar

- **What:** a "Google Calendar" link beside "Add to calendar" on each upcoming confirmed booking.
- **Why:** most people use Google Calendar, and one click is easier than downloading and importing a file.
- **How:** the link opens Google Calendar's own "create event" page, prefilled with the event name, venue, a
  two-hour slot in UTC (the same length as the .ics file) and the ticket count, code, total and booking reference.
  It needs no Google sign-in, API key or server call, and nothing is saved until the user presses Save in Google.
  Every field is URL-encoded, so names with `&`, `#`, `%`, accents or line breaks arrive intact. It is not shown
  for cancelled bookings, events that have started, or an unreadable date. It opens in a new tab with
  `rel="noopener noreferrer"`.

### QR e-tickets and door check-in

- **What:** a "Ticket" button on each confirmed booking shows an e-ticket with a QR code, the 8-character
  reference, seats, venue and, once used, the check-in time. Admins get a "Check-in" button per event that opens
  the door screen. Door staff can also point a phone camera at the QR: it opens a page for that ticket with the
  guest, seats and event and a single "Check in" button. Served by `GET /admin/tickets/:bookingId`,
  `POST /admin/events/:id/check-in` and `DELETE /admin/events/:id/check-in/:bookingId`.
- **Why:** a booking system is only finished when guests can get in, and organisers need to know a ticket can't be
  used twice.
- **How:** the QR code holds a link, `https://<site>/check-in/<booking id>`, and is drawn in the browser as an
  SVG. A phone camera only offers to open a QR that holds a web link, so plain text would show "No usable data
  found". Opening the link only shows the ticket; nobody is checked in until staff press the button, and a guest
  who opens their own ticket is told to show it at the door. The door screen accepts the link, the older
  `TICKETHIVE:<booking id>` text, the bare booking id or the reference, and works with
  handheld scanners that type the code and press Enter: the box clears and refocuses after each guest, and a
  refused code stays selected so it can be corrected.
  - A ticket checks in exactly once. The check-in is one conditional `UPDATE ... WHERE checkedInAt IS NULL`, so
    simultaneous scans let a guest in once, and a second scan shows when the ticket was first used.
  - Refused with a clear message: cancelled bookings, a ticket for another event (named), a reference shared by
    two bookings, codes that aren't TicketHive tickets, and scans more than 24 hours after the event starts.
  - A checked-in booking can't be cancelled, so its seats are never resold; a cancel and a scan that arrive
    together can't both succeed. A mistaken check-in can be undone.
  - The door screen keeps a running "x of y tickets checked in" count, and the attendee list and its CSV show
    who has arrived.

### Attendee list with CSV export (admin)

- **What:** an "Attendees" button per event in the admin table, showing who has confirmed tickets, with
  "Download CSV". Served by `GET /admin/events/:id/attendees` (`?format=csv` for the file).
- **Why:** organisers need a door list and a way to contact ticket holders.
- **How:** confirmed bookings only, oldest first, with the ticket total. The CSV follows RFC 4180 and neutralises
  cells that start with `=`, `+`, `-`, `@`, tab or carriage return, so a name like `=HYPERLINK(...)` can't run as a
  formula when the file is opened in Excel or Sheets (CSV injection).

### Organiser cancels an event

- **What:** a "Cancel" button per upcoming event on the admin page, with an optional reason for guests. Every
  confirmed booking is cancelled and its seats released, and each guest and everyone on the waitlist gets a notice.
  The event then shows "Cancelled by the organiser" with the reason on My Bookings. Served by
  `POST /events/:id/cancel`.
- **Why:** deleting an event that people have paid for loses their bookings; real platforms such as
  [Eventbrite](https://www.eventbrite.com/organizer/features/all-features/) cancel instead and tell attendees.
- **How:** one transaction marks the event first with a conditional update, so a booking racing the
  cancellation either lands before it (and is cancelled too) or is refused. Bookings are cancelled with one
  `UPDATE ... RETURNING`, so a guest cancelling at the same moment is never counted twice. Notices go out only
  after the transaction commits.
  - A cancelled event can't be edited, booked, given seats, waitlisted or checked into, and drops out of the event
    list and search. Started events and already-cancelled events are refused with a clear 409.
  - The reason is trimmed, kept to 500 characters and collapsed to one line, so it can't break the notice.

### Waitlist for sold-out events

- **What:** a sold-out event shows "Join waitlist" instead of a dead button. Guests see their place ("#2 on the
  waitlist") on the event card and on My Bookings, and can leave at any time. When seats come back (a cancellation,
  an admin adding seats, or an edit that raises the seat count), everyone waiting gets a notice in join order.
  Served by `POST` and `DELETE /events/:id/waitlist` and `GET /waitlist/me`.
- **Why:** a full event still has demand, and organisers want to resell freed seats.
  [Eventbrite's waitlist](https://www.eventbrite.com/event-ticketing/waitlist/) works the same way.
- **How:** notices go to everyone at once and seats go to whoever books first, so no seat is held for someone who
  never comes back. Joining locks the event row, so a join and a freed seat can't cross.
  - You can only join when the event is really sold out, upcoming and not cancelled, and not if you already hold
    the 10-ticket maximum. Joining twice keeps your place.
  - Booking a ticket takes you off that event's waitlist; started events drop off your list and out of the
    dashboard's waiting count.
  - The admin dashboard shows how many people are waiting per event and in total.

### Promo codes

- **What:** admins create percentage-off codes from a "Promo codes" button on the admin page, optionally for one
  event, with a use limit and a last day, and can switch a code off. Guests type a code in the booking window,
  see the discount and new total before they book, and see "Saved ₹X with CODE" on My Bookings. Served by
  `GET` and `POST /admin/promo-codes`, `POST /admin/promo-codes/:id/deactivate`, `POST /events/:id/promo-check`, and
  an optional `promoCode` when booking.
- **Why:** discount codes are one of the most used organiser tools
  ([Eventbrite promo codes](https://www.eventbrite.co.uk/l/promo-codes/)).
- **How:** a use is claimed with one conditional `UPDATE ... SET usedCount = usedCount + 1 WHERE` the code is active,
  not expired, valid for the event and under its limit, inside the booking transaction. Two guests racing for the
  last use can't both get it, and a failed booking never spends a use. A database check keeps uses under the limit.
  - Codes are case-insensitive, 3-32 letters, digits, `-` or `_`, 1-100% off in whole percent. The discount is
    rounded to the paisa and the total can't go below zero.
  - Refused with a clear reason: unknown, switched off, expired, for another event, used up, or for an event that
    has started or been cancelled. A rejected code is dropped from the booking window so it can't block the booking.
  - A repeat of a booking with the same Idempotency-Key must use the same code. A use is spent when the booking is
    made and isn't given back if the guest later cancels, so a code can't be reused by booking and cancelling.

### Smaller fixes found while testing

- The event form now uses the server's code rule (3-20 letters, digits or dashes) instead of allowing 32
  characters and underscores that the server then rejected.
- Adding seats can no longer push an event past 1,000,000 seats (the limit create and edit already used), and is
  refused for events that have already started, matching the admin screen.
- Raising an event's seat count by editing it now tells the waitlist, as adding seats does.
- An edit that arrived at the same moment as a cancellation could bring the event back; edits now only apply to
  events that are not cancelled.
- Started events no longer appear on a guest's waitlist, in the dashboard's waiting count, or in promo code
  previews.
- The cancellation notice now says when the event was due, instead of reading as the day it was cancelled.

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

### Continuous deployment

Every push to `main` runs the full CI pipeline. Only when the backend, frontend and Docker smoke-test jobs all pass
does the **Deploy to Render** job start a deploy through Render's deploy hook
([`scripts/render-deploy.sh`](scripts/render-deploy.sh)). It then polls `GET /api/version` until the live site
reports the merged commit, so a deploy that fails or never starts turns the pipeline red instead of going unnoticed.
Pull requests never deploy.

One-time setup:

1. In the Render dashboard, open the `tickethive` service, then **Settings → Deploy Hook**, and copy the URL.
2. In GitHub, open **Settings → Secrets and variables → Actions** and add it as the repository secret
   `RENDER_DEPLOY_HOOK_URL`.
3. In Render **Settings → Auto-Deploy**, choose **Off** so Render does not start a second deploy of its own. Avoid
   **After CI Checks Pass** here: the Claude GitHub App adds an empty check suite to every commit that stays
   queued, so Render keeps waiting and never deploys.

Until the secret is set, the deploy job passes with a notice and starts nothing.

Without the secret the job skips the deploy with a notice instead of failing.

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
cd backend && createdb booking_test && npm test        # 366 tests, real Postgres
cd frontend && npm test                                 # 215 tests
npm run test:coverage   # backend      /  npm run coverage   # frontend
```

| Package | Tests | Statements | Branches | Functions | Lines |
| --- | --- | --- | --- | --- | --- |
| Backend | 366 | 98.04% | 90.41% | 98.45% | 98.64% |
| Frontend | 215 | 93.06% | 86.78% | 93.24% | 96.36% |

Full backend test list: [backend/docs/test-report.md](backend/docs/test-report.md). CI runs both suites with
coverage on every push and pull request, writes a coverage table to the run summary, and boots the Docker
Compose stack for a smoke test.

## API

All endpoints are under `/api`. Everything except health, version, register, login, forgot password and reset password needs
`Authorization: Bearer <token>`.
Full reference: Swagger UI at `/api/docs` or [backend/docs/api.md](backend/docs/api.md).

| Method | Path | Who |
| --- | --- | --- |
| GET | `/health`, `/version` (deployed commit) | public |
| POST | `/auth/register`, `/auth/login` | public (rate limited) |
| POST | `/auth/forgot-password`, `/auth/reset-password` | public (rate limited) |
| POST | `/auth/change-password` | user (rate limited) |
| GET | `/auth/me` | user |
| GET | `/events`, `/events/search`, `/events/:id` | user |
| POST / PUT / DELETE | `/events`, `/events/:id` | admin |
| POST | `/events/:id/add-seats` | admin |
| POST | `/events/:id/book` (optional `Idempotency-Key` header and `promoCode`) | user |
| GET | `/bookings/me` | user |
| POST | `/bookings/:id/cancel` | booking owner |
| GET | `/bookings/:id/calendar.ics` | booking owner |
| GET | `/admin/stats` | admin |
| GET | `/admin/events/:id/attendees` (`?format=csv`) | admin |
| POST | `/admin/events/:id/check-in` | admin |
| DELETE | `/admin/events/:id/check-in/:bookingId` | admin |
| POST | `/events/:id/cancel` | admin |
| POST / DELETE | `/events/:id/waitlist` | user |
| GET | `/waitlist/me` | user |
| POST | `/events/:id/promo-check` | user |
| GET / POST | `/admin/promo-codes` | admin |
| POST | `/admin/promo-codes/:id/deactivate` | admin |

Errors are always `{ "error": "message", "details"?: [{ "path", "message" }] }` with 400, 401, 403, 404, 409,
413, 422, 429 or 500.

## Project structure

```
backend/      Express API: modules/<feature>/{schemas,routes,service,dto}, Prisma schema and migrations, tests
frontend/     React SPA: api client, auth, pages, pure business rules in lib/, tests
docs/         README screenshots, the prompting playbook, and the features and prompts list
.github/      CI workflow
prompts/      Exported AI chat history (see My AI Usage)
docker-compose.yml
```

Design notes for each side: [backend/README.md](backend/README.md#design) and
[frontend/README.md](frontend/README.md#structure).

## Design decisions and trade-offs

The choices that shape the app are written up as short decision records in [docs/decisions](docs/decisions/README.md): preventing overbooking with one conditional update, idempotency keys, stateless JWTs with a token version, exact decimal money, and request IDs with graceful shutdown. Each one names the alternatives considered and what the choice costs.

**What I'd do with more time**

- Send email from a domain of our own (SPF and DKIM set up) rather than a single verified address, and add HTML templates.
- Move the session token from `localStorage` to an httpOnly cookie with CSRF protection, and add refresh tokens.
- Add browser end-to-end tests (for example Playwright) to CI alongside the unit and integration suites.
- Deliver notifications from a background job queue instead of in-process, so a slow mail server can never delay a request.
- Add metrics and tracing (for example OpenTelemetry) on top of the request IDs.
- Upgrade Prisma to version 7. `npm audit` flags two advisories in packages that only the Prisma command-line tool loads when it reads its config (not on any request path); the fix is a major version upgrade, which I chose not to rush before the deadline.
- Clear the remaining `set-state-in-effect` lint warnings by moving data loading into a small fetching hook.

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

**Tools:** I used only Claude Code (Anthropic's Claude) for development. Every commit it helped with carries a `Co-Authored-By: Claude` trailer, and the chat exports are in [`prompts/`](prompts/), with only private details such as my mailbox removed. A structured summary of the main prompts, the rules each gave the AI and why, is in [docs/prompting-playbook.md](docs/prompting-playbook.md). Every feature and every prompt I gave are listed on one page in [docs/features-and-prompts.md](docs/features-and-prompts.md).

**How I used it**

- I decided on the features, system design, security requirements and development flow, and guided Claude to implement them step by step.
- Each backend feature was built test first: a failing test, then the code to pass it, then a refactor.
- I focused my reviews on the booking logic, security, database consistency and edge cases, to make sure everything worked as expected.

**Why this stack:** I chose Node.js, PostgreSQL and React because they are reliable, scalable and easy to work with, especially for applications that handle many users at the same time.

**Reflection:** I learned how important it is to give AI clear instructions, to test its code properly and never to trust AI-generated code blindly. Next time, I would plan the edge cases earlier.
