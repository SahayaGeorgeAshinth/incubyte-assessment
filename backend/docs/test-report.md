# Backend test report

Generated 2026-12-13T08:35Z with `npm run test:coverage` against PostgreSQL 16.

```
Statements   : 99.26% ( 679/684 )
Branches     : 90.82% ( 188/207 )
Functions    : 100% ( 165/165 )
Lines        : 99.51% ( 615/618 )
Test Suites: 22 passed, 22 total
Tests:       264 passed, 264 total
```

## Test cases

```
PASS tests/integration/events.test.ts
  access control
    ✓ requires a token to list events (204 ms)
    ✓ forbids regular users from creating events (37 ms)
    ✓ forbids regular users from updating, deleting or adding seats (46 ms)
  role changes
    ✓ takes effect immediately: a demoted admin loses access even with an old token (31 ms)
  POST /api/events
    ✓ creates an event and returns it with numeric price and normalised code and category (34 ms)
    ✓ rejects a duplicate event code with a clear 409 (110 ms)
    ✓ treats event codes as case-insensitive when checking uniqueness (44 ms)
    ✓ rejects missing code with 400 (29 ms)
    ✓ rejects code with spaces inside with 400 (29 ms)
    ✓ rejects code too short with 400 (28 ms)
    ✓ rejects code too long with 400 (29 ms)
    ✓ rejects missing name with 400 (28 ms)
    ✓ rejects blank venue with 400 (28 ms)
    ✓ rejects unknown category with 400 (27 ms)
    ✓ rejects invalid date with 400 (29 ms)
    ✓ rejects date in the past with 400 (34 ms)
    ✓ rejects negative price with 400 (29 ms)
    ✓ rejects price with more than 2 decimals with 400 (27 ms)
    ✓ rejects price as a string with 400 (27 ms)
    ✓ rejects fractional seats with 400 (29 ms)
    ✓ rejects negative seats with 400 (29 ms)
    ✓ allows a free event (price 0) and an event with 0 seats (31 ms)
  GET /api/events
    ✓ lists only upcoming events, soonest first (35 ms)
    ✓ returns an empty list when there are no upcoming events (32 ms)
  GET /api/events/:id
    ✓ returns a single event (35 ms)
    ✓ returns 404 for unknown id 00000000-0000-0000-0000-000000000000 (31 ms)
    ✓ returns 404 for unknown id not-a-uuid (28 ms)
  PUT /api/events/:id
    ✓ updates only the provided fields (33 ms)
    ✓ allows keeping the event's own code (33 ms)
    ✓ rejects changing the code to one another event uses (37 ms)
    ✓ rejects an empty update (28 ms)
    ✓ rejects moving an event into the past (30 ms)
    ✓ returns 404 for an unknown event (30 ms)
  DELETE /api/events/:id
    ✓ deletes the event (34 ms)
    ✓ returns 404 for an unknown event (27 ms)
  POST /api/events/:id/add-seats
    ✓ increases seats available by the given amount (32 ms)
    ✓ rejects zero seats with 400 and leaves seats unchanged (31 ms)
    ✓ rejects negative seats with 400 and leaves seats unchanged (33 ms)
    ✓ rejects fractional seats with 400 and leaves seats unchanged (30 ms)
    ✓ rejects a string seats with 400 and leaves seats unchanged (31 ms)
    ✓ rejects too large seats with 400 and leaves seats unchanged (29 ms)
    ✓ rejects missing seats with 400 and leaves seats unchanged (28 ms)
    ✓ refuses to push an event past 1,000,000 seats with 409 and leaves seats unchanged (32 ms)
    ✓ allows reaching exactly 1,000,000 seats (30 ms)
    ✓ refuses to add seats to an event that has already started (30 ms)
    ✓ returns 404 for an unknown event (28 ms)
  GET /api/events/search
    ✓ matches name case-insensitively and partially, upcoming only (35 ms)
    ✓ filters by venue (32 ms)
    ✓ filters by category case-insensitively (33 ms)
    ✓ filters by an inclusive date range (32 ms)
    ✓ treats a date-only "to" as the end of that day (31 ms)
    ✓ filters by an inclusive price range (33 ms)
    ✓ combines filters (31 ms)
    ✓ includes past events when includePast=true (33 ms)
    ✓ returns all upcoming events when no filters are given (31 ms)
    ✓ returns an empty list when nothing matches (32 ms)
    ✓ ignores empty filter values, as sent by an untouched search form (31 ms)
    ✓ treats SQL wildcard characters in text filters literally (40 ms)
    ✓ rejects from after to with 400 (30 ms)
    ✓ rejects minPrice above maxPrice with 400 (29 ms)
    ✓ rejects an invalid date with 400 (31 ms)
    ✓ rejects a non-numeric price with 400 (31 ms)
    ✓ rejects a negative price with 400 (29 ms)
    ✓ rejects an unknown category with 400 (31 ms)
PASS tests/integration/check-in.test.ts
  POST /api/admin/events/:id/check-in
    ✓ checks in a ticket from its QR code and reports the door count (199 ms)
    ✓ accepts the bare booking id, any letter case and surrounding spaces (40 ms)
    ✓ accepts the 8-character reference printed on the ticket (36 ms)
    ✓ asks for the full code when a short reference matches more than one booking (33 ms)
    ✓ reports a second scan of the same ticket without checking it in again (40 ms)
    ✓ lets exactly one of several simultaneous scans check the ticket in (64 ms)
    ✓ refuses a cancelled booking (36 ms)
    ✓ refuses a ticket for a different event and names that event (38 ms)
    ✓ does not find a reference that belongs to another event (35 ms)
    ✓ returns 404 for a well-formed code that matches no booking (34 ms)
    ✓ rejects an empty code with 400 (32 ms)
    ✓ rejects a missing code with 400 (28 ms)
    ✓ rejects a code that is not text with 400 (30 ms)
    ✓ rejects a QR code from somewhere else with 400 (35 ms)
    ✓ rejects a reference that is too short with 400 (28 ms)
    ✓ rejects an absurdly long code with 400 (40 ms)
    ✓ closes check-in a day after the event starts (32 ms)
    ✓ still allows check-in after the doors open and the event has started (38 ms)
    ✓ returns 404 for an unknown event (28 ms)
    ✓ is for admins only (34 ms)
  DELETE /api/admin/events/:id/check-in/:bookingId
    ✓ undoes a check-in made by mistake (59 ms)
    ✓ is harmless for a ticket that was never checked in (41 ms)
    ✓ returns 404 for a booking of another event or no booking at all (48 ms)
    ✓ returns 404 for an unknown event (28 ms)
    ✓ counts nothing for an event whose only booking was cancelled (42 ms)
    ✓ is for admins only (34 ms)
  check-in and the rest of the app
    ✓ stops a checked-in booking from being cancelled, so its seats are not resold (54 ms)
    ✓ lets a cancel and a scan that arrive together never both succeed (161 ms)
    ✓ shows the check-in time on the guest’s own booking (40 ms)
    ✓ marks who has arrived on the attendee list and in its CSV (55 ms)
PASS tests/integration/bookings.test.ts
  POST /api/events/:id/book
    ✓ creates a confirmed booking, priced at the current ticket price, and decrements seats (171 ms)
    ✓ allows booking every remaining seat (39 ms)
    ✓ rejects more tickets than seats available with 409 and leaves seats unchanged (43 ms)
    ✓ rejects booking a sold-out event (40 ms)
    ✓ rejects zero tickets with 400 and leaves seats unchanged (38 ms)
    ✓ rejects negative tickets with 400 and leaves seats unchanged (39 ms)
    ✓ rejects fractional tickets with 400 and leaves seats unchanged (37 ms)
    ✓ rejects a numeric string tickets with 400 and leaves seats unchanged (33 ms)
    ✓ rejects null tickets with 400 and leaves seats unchanged (33 ms)
    ✓ rejects missing tickets with 400 and leaves seats unchanged (32 ms)
    ✓ rejects above the per-booking limit of 10 tickets with 400 and leaves seats unchanged (33 ms)
    ✓ rejects booking an event that has already started (34 ms)
    ✓ returns 404 for an unknown event (31 ms)
    ✓ requires authentication (29 ms)
    ✓ never oversells under concurrent requests (124 ms)
  GET /api/bookings/me
    ✓ returns only the caller's bookings, newest first, with event details (61 ms)
    ✓ keeps the price paid even if the ticket price changes later (49 ms)
    ✓ returns an empty list for a user with no bookings (27 ms)
    ✓ requires authentication (29 ms)
  POST /api/bookings/:id/cancel
    ✓ cancels the booking and returns its tickets to the event (46 ms)
    ✓ forbids cancelling someone else's booking, even for an admin (50 ms)
    ✓ rejects cancelling the same booking twice without returning seats twice (57 ms)
    ✓ returns seats only once when the same cancel is sent concurrently (57 ms)
    ✓ rejects cancelling once the event has started (37 ms)
    ✓ returns 404 for unknown booking 00000000-0000-0000-0000-000000000000 (29 ms)
    ✓ returns 404 for unknown booking nope (29 ms)
  deleting events that have bookings
    ✓ refuses to delete an upcoming event with confirmed bookings (42 ms)
    ✓ deletes an event whose bookings are all cancelled, together with those bookings (50 ms)
PASS tests/integration/concurrency.test.ts
  seat inventory under concurrent load
    ✓ never oversells when many users request different ticket counts at once (272 ms)
    ✓ sells out exactly when demand exceeds supply by single tickets (195 ms)
    ✓ keeps the invariant when bookings and cancellations interleave (110 ms)
    ✓ keeps the invariant when an admin adds seats during a booking rush (134 ms)
    ✓ lets only one of many concurrent cancels of the same booking return seats (88 ms)
PASS tests/integration/idempotency.test.ts
  Idempotent booking (Idempotency-Key header)
    ✓ replays the original booking when the same key is sent again, without taking more seats (165 ms)
    ✓ treats different keys as different bookings (42 ms)
    ✓ scopes keys to the user, so two people can use the same key independently (42 ms)
    ✓ rejects reusing a key for a different request with 422 and changes nothing (42 ms)
    ✓ books exactly once when many identical requests race (168 ms)
    ✓ does not remember a key when the booking failed, so the same key can succeed later (39 ms)
    ✓ replays the booking in its current state, even after it was cancelled (53 ms)
    ✓ rejects a key that is empty with 400 (26 ms)
    ✓ rejects a key that is too long with 400 (30 ms)
    ✓ rejects a key that is full of unsafe characters with 400 (40 ms)
    ✓ still books normally without a key (55 ms)
PASS tests/integration/auth.test.ts
  POST /api/auth/register
    ✓ creates a USER account and returns a token without exposing the password hash (142 ms)
    ✓ stores a bcrypt hash, never the plain password (30 ms)
    ✓ normalises the email to lower case and trims whitespace (26 ms)
    ✓ rejects a duplicate email regardless of case with 409 (156 ms)
    ✓ ignores a client-supplied role so nobody can self-register as ADMIN (25 ms)
    ✓ rejects missing name with 400 and points at the field (19 ms)
    ✓ rejects blank name with 400 and points at the field (18 ms)
    ✓ rejects name over 100 chars with 400 and points at the field (19 ms)
    ✓ rejects missing email with 400 and points at the field (18 ms)
    ✓ rejects invalid email with 400 and points at the field (18 ms)
    ✓ rejects missing password with 400 and points at the field (20 ms)
    ✓ rejects short password with 400 and points at the field (18 ms)
    ✓ rejects password without a digit with 400 and points at the field (22 ms)
    ✓ rejects password without a letter with 400 and points at the field (16 ms)
    ✓ rejects password over 72 chars with 400 and points at the field (16 ms)
    ✓ rejects non-string password with 400 and points at the field (16 ms)
  POST /api/auth/login
    ✓ returns a token and the user for valid credentials (26 ms)
    ✓ accepts the email in any case (25 ms)
    ✓ rejects a wrong password with a generic 401 (25 ms)
    ✓ rejects an unknown email with the same generic 401 (no account enumeration) (26 ms)
    ✓ rejects a missing password with 400 (22 ms)
  GET /api/auth/me (authentication middleware)
    ✓ returns the current user for a valid token (31 ms)
    ✓ rejects a request without a token (18 ms)
    ✓ rejects a non-bearer scheme (17 ms)
    ✓ rejects an empty bearer token (18 ms)
    ✓ rejects a garbage token (21 ms)
    ✓ rejects a token signed with a different secret (26 ms)
    ✓ rejects an expired token (29 ms)
    ✓ rejects an unsigned (alg "none") token (28 ms)
    ✓ rejects a valid token whose user no longer exists (27 ms)
PASS tests/integration/password-reset.test.ts
  POST /api/auth/forgot-password
    ✓ sends a single-use reset link for a known email and answers generically (181 ms)
    ✓ gives the same answer for an unknown email and sends nothing, so accounts cannot be discovered (30 ms)
    ✓ stores only a hash of the token, never the token itself (32 ms)
    ✓ rejects an invalid email with 400 (26 ms)
  POST /api/auth/reset-password
    ✓ sets the new password, so the old one stops working (50 ms)
    ✓ signs out every existing session of the account (47 ms)
    ✓ works only once (46 ms)
    ✓ lets exactly one of several simultaneous uses of the same link succeed (51 ms)
    ✓ rejects an expired link (38 ms)
    ✓ invalidates older links when a new one is requested (51 ms)
    ✓ rejects a made-up token (33 ms)
    ✓ applies the same password rules as registration and keeps the link usable (37 ms)
    ✓ cannot be used to take over a different account (57 ms)
  reset link delivery
    ✓ still answers 202 when delivery fails, and logs the failure without the link (33 ms)
    ✓ the default notifier writes the link to the server log (23 ms)
PASS tests/integration/ticket-limit.test.ts
  Per-person ticket limit for one event
    ✓ is 10 tickets (193 ms)
    ✓ allows several bookings up to the limit in total (52 ms)
    ✓ rejects a booking that would take the person past the limit, and keeps the seats (46 ms)
    ✓ does not count cancelled bookings (36 ms)
    ✓ counts each event and each person separately (52 ms)
    ✓ holds under parallel requests from the same person (79 ms)
PASS tests/integration/stats.test.ts
  GET /api/admin/stats
    ✓ requires authentication (160 ms)
    ✓ is forbidden for regular users (35 ms)
    ✓ returns zeroed totals and no events when nothing exists (43 ms)
    ✓ reports seats sold, revenue and occupancy per event from confirmed bookings only (43 ms)
    ✓ aggregates totals across all events and counts only future ones as upcoming (40 ms)
    ✓ reports zero occupancy for an event with no capacity instead of dividing by zero (34 ms)
    ✓ orders events by date, soonest first (33 ms)
PASS tests/integration/change-password.test.ts
  POST /api/auth/change-password
    ✓ changes the password and returns a fresh token for the current session (183 ms)
    ✓ signs out other sessions that used the old password (42 ms)
    ✓ rejects a wrong current password with 400 and changes nothing (34 ms)
    ✓ rejects a new password equal to the current one (26 ms)
    ✓ applies the registration password rules to the new password (22 ms)
    ✓ requires a signed-in user (23 ms)
  POST /api/auth/change-password for protected demo accounts
    ✓ refuses with 403 for an account listed in PROTECTED_ACCOUNTS and keeps the old password (32 ms)
    ✓ still lets accounts that are not listed change their password (29 ms)
PASS tests/integration/attendees.test.ts
  GET /api/admin/events/:id/attendees
    ✓ lists confirmed bookings in booking order with the ticket total (192 ms)
    ✓ returns an empty list for an event nobody has booked (40 ms)
    ✓ exports a CSV that is safe to open in a spreadsheet (43 ms)
    ✓ rejects an unknown format with 400 (47 ms)
    ✓ returns 404 for an unknown event (42 ms)
    ✓ is for admins only (51 ms)
PASS tests/integration/docs.test.ts
  API documentation
    ✓ serves a valid OpenAPI 3 document at /api/openapi.json (139 ms)
    ✓ documents every public endpoint of the API (7 ms)
    ✓ serves interactive Swagger UI at /api/docs without needing a token (4 ms)
PASS tests/integration/calendar.test.ts
  GET /api/bookings/:id/calendar.ics
    ✓ downloads the booking as an iCalendar file named after the event code (164 ms)
    ✓ hides other people's bookings with 403 (51 ms)
    ✓ returns 404 for an unknown booking and 401 without a token (39 ms)
PASS tests/integration/security.test.ts
  security headers
    ✓ sets hardened HTTP headers on every response (9 ms)
  rate limiting
    ✓ throttles repeated auth attempts with a JSON 429 and standard RateLimit headers (83 ms)
    ✓ applies the auth limit to /api/auth/forgot-password, so reset links and current passwords cannot be brute forced (9 ms)
    ✓ applies the auth limit to /api/auth/reset-password, so reset links and current passwords cannot be brute forced (9 ms)
    ✓ applies the auth limit to /api/auth/change-password, so reset links and current passwords cannot be brute forced (8 ms)
    ✓ keeps the auth limit separate from the rest of the API (17 ms)
    ✓ applies a general limit to all API routes (6 ms)
    ✓ does not share counters between separately created apps (15 ms)
PASS tests/integration/static.test.ts
  serving the built website (single-service deploys)
    ✓ serves index.html at the root (9 ms)
    ✓ serves static assets with long-lived caching (3 ms)
    ✓ falls back to index.html for client-side routes (2 ms)
    ✓ keeps JSON 404s for unknown API routes (2 ms)
    ✓ still answers API requests (2 ms)
    ✓ returns 404 for a missing asset instead of the HTML shell (1 ms)
  without a static directory
    ✓ does not serve anything outside /api (3 ms)
PASS tests/integration/app.test.ts
  app basics
    ✓ GET /api/health reports the service is up (4 ms)
    ✓ returns a JSON 404 for unknown routes (20 ms)
    ✓ returns 400 with a clear error for malformed JSON bodies (15 ms)
    ✓ allows the configured frontend origin via CORS (2 ms)
PASS tests/unit/errorHandler.test.ts
  errorHandler
    ✓ maps HttpErrors to their status and message (7 ms)
    ✓ hides unexpected errors behind a generic 500 (2 ms)
    ✓ rejects oversized bodies with 413 (2 ms)
PASS tests/unit/auth.service.test.ts
  AuthService.login
    ✓ still runs a password comparison for unknown emails, so response time does not reveal which emails exist (6 ms)
PASS tests/unit/calendar.test.ts
  escapeIcsText
    ✓ escapes backslashes, semicolons, commas and newlines as RFC 5545 requires
  foldIcsLine
    ✓ leaves lines of 75 characters or fewer alone
    ✓ folds longer lines with CRLF and a leading space
    ✓ never splits a multi-byte character (1 ms)
  bookingToIcs
    ✓ builds a VCALENDAR with one event at the booked time and place (5 ms)
    ✓ marks a cancelled booking as cancelled (1 ms)
    ✓ escapes user-entered text so it cannot inject calendar properties
    ✓ says "1 ticket" in the singular (1 ms)
PASS tests/unit/env.test.ts
  env
    ✓ refuses to start without a JWT secret (5 ms)
    ✓ refuses a JWT secret shorter than 32 characters
    ✓ parses a comma-separated list of CORS origins
    ✓ defaults the port to 4000
    ✓ parses PROTECTED_ACCOUNTS as a lower-cased email list, empty by default (1 ms)
PASS tests/unit/csv.test.ts
  toCsv
    ✓ writes a header row and one CRLF-terminated row per record (1 ms)
    ✓ quotes fields containing commas, quotes or line breaks, doubling inner quotes
    ✓ neutralises "=SUM(A1)" so spreadsheets do not run it as a formula
    ✓ neutralises "+1" so spreadsheets do not run it as a formula
    ✓ neutralises "-1" so spreadsheets do not run it as a formula
    ✓ neutralises "@cmd" so spreadsheets do not run it as a formula
    ✓ neutralises "\tx" so spreadsheets do not run it as a formula
    ✓ neutralises "\rx" so spreadsheets do not run it as a formula
    ✓ leaves ordinary negative numbers alone when they are numbers, not text
PASS tests/unit/requireRole.test.ts
  requireRole
    ✓ lets an admin through
    ✓ forbids a regular user
    ✓ rejects an unauthenticated request
Test Suites: 22 passed, 22 total
Tests:       264 passed, 264 total
```
