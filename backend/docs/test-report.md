# Backend test report

Generated 2026-12-13T08:03Z with `npm run test:coverage` against PostgreSQL 16.

```
Statements   : 99.18% ( 610/615 )
Branches     : 91.07% ( 153/168 )
Functions    : 100% ( 156/156 )
Lines        : 99.46% ( 556/559 )
Test Suites: 21 passed, 21 total
Tests:       234 passed, 234 total
```

## Test cases

```
PASS tests/integration/events.test.ts
  access control
    ✓ requires a token to list events (166 ms)
    ✓ forbids regular users from creating events (36 ms)
    ✓ forbids regular users from updating, deleting or adding seats (40 ms)
  role changes
    ✓ takes effect immediately: a demoted admin loses access even with an old token (28 ms)
  POST /api/events
    ✓ creates an event and returns it with numeric price and normalised code and category (28 ms)
    ✓ rejects a duplicate event code with a clear 409 (100 ms)
    ✓ treats event codes as case-insensitive when checking uniqueness (35 ms)
    ✓ rejects missing code with 400 (27 ms)
    ✓ rejects code with spaces inside with 400 (32 ms)
    ✓ rejects code too short with 400 (27 ms)
    ✓ rejects code too long with 400 (27 ms)
    ✓ rejects missing name with 400 (24 ms)
    ✓ rejects blank venue with 400 (26 ms)
    ✓ rejects unknown category with 400 (25 ms)
    ✓ rejects invalid date with 400 (25 ms)
    ✓ rejects date in the past with 400 (26 ms)
    ✓ rejects negative price with 400 (26 ms)
    ✓ rejects price with more than 2 decimals with 400 (26 ms)
    ✓ rejects price as a string with 400 (29 ms)
    ✓ rejects fractional seats with 400 (25 ms)
    ✓ rejects negative seats with 400 (25 ms)
    ✓ allows a free event (price 0) and an event with 0 seats (26 ms)
  GET /api/events
    ✓ lists only upcoming events, soonest first (29 ms)
    ✓ returns an empty list when there are no upcoming events (26 ms)
  GET /api/events/:id
    ✓ returns a single event (27 ms)
    ✓ returns 404 for unknown id 00000000-0000-0000-0000-000000000000 (24 ms)
    ✓ returns 404 for unknown id not-a-uuid (27 ms)
  PUT /api/events/:id
    ✓ updates only the provided fields (30 ms)
    ✓ allows keeping the event's own code (29 ms)
    ✓ rejects changing the code to one another event uses (29 ms)
    ✓ rejects an empty update (25 ms)
    ✓ rejects moving an event into the past (26 ms)
    ✓ returns 404 for an unknown event (29 ms)
  DELETE /api/events/:id
    ✓ deletes the event (31 ms)
    ✓ returns 404 for an unknown event (26 ms)
  POST /api/events/:id/add-seats
    ✓ increases seats available by the given amount (30 ms)
    ✓ rejects zero seats with 400 and leaves seats unchanged (28 ms)
    ✓ rejects negative seats with 400 and leaves seats unchanged (26 ms)
    ✓ rejects fractional seats with 400 and leaves seats unchanged (26 ms)
    ✓ rejects a string seats with 400 and leaves seats unchanged (25 ms)
    ✓ rejects too large seats with 400 and leaves seats unchanged (26 ms)
    ✓ rejects missing seats with 400 and leaves seats unchanged (25 ms)
    ✓ refuses to push an event past 1,000,000 seats with 409 and leaves seats unchanged (28 ms)
    ✓ allows reaching exactly 1,000,000 seats (26 ms)
    ✓ refuses to add seats to an event that has already started (27 ms)
    ✓ returns 404 for an unknown event (25 ms)
  GET /api/events/search
    ✓ matches name case-insensitively and partially, upcoming only (34 ms)
    ✓ filters by venue (28 ms)
    ✓ filters by category case-insensitively (27 ms)
    ✓ filters by an inclusive date range (30 ms)
    ✓ treats a date-only "to" as the end of that day (27 ms)
    ✓ filters by an inclusive price range (29 ms)
    ✓ combines filters (28 ms)
    ✓ includes past events when includePast=true (29 ms)
    ✓ returns all upcoming events when no filters are given (31 ms)
    ✓ returns an empty list when nothing matches (29 ms)
    ✓ ignores empty filter values, as sent by an untouched search form (29 ms)
    ✓ treats SQL wildcard characters in text filters literally (35 ms)
    ✓ rejects from after to with 400 (28 ms)
    ✓ rejects minPrice above maxPrice with 400 (27 ms)
    ✓ rejects an invalid date with 400 (31 ms)
    ✓ rejects a non-numeric price with 400 (28 ms)
    ✓ rejects a negative price with 400 (27 ms)
    ✓ rejects an unknown category with 400 (28 ms)
PASS tests/integration/password-reset.test.ts
  POST /api/auth/forgot-password
    ✓ sends a single-use reset link for a known email and answers generically (118 ms)
    ✓ gives the same answer for an unknown email and sends nothing, so accounts cannot be discovered (19 ms)
    ✓ stores only a hash of the token, never the token itself (22 ms)
    ✓ rejects an invalid email with 400 (17 ms)
  POST /api/auth/reset-password
    ✓ sets the new password, so the old one stops working (54 ms)
    ✓ signs out every existing session of the account (44 ms)
    ✓ works only once (55 ms)
    ✓ lets exactly one of several simultaneous uses of the same link succeed (34 ms)
    ✓ rejects an expired link (26 ms)
    ✓ invalidates older links when a new one is requested (37 ms)
    ✓ rejects a made-up token (20 ms)
    ✓ applies the same password rules as registration and keeps the link usable (29 ms)
    ✓ cannot be used to take over a different account (36 ms)
  reset link delivery
    ✓ still answers 202 when delivery fails, and logs the failure without the link (22 ms)
    ✓ the default notifier writes the link to the server log (18 ms)
PASS tests/integration/bookings.test.ts
  POST /api/events/:id/book
    ✓ creates a confirmed booking, priced at the current ticket price, and decrements seats (133 ms)
    ✓ allows booking every remaining seat (37 ms)
    ✓ rejects more tickets than seats available with 409 and leaves seats unchanged (35 ms)
    ✓ rejects booking a sold-out event (35 ms)
    ✓ rejects zero tickets with 400 and leaves seats unchanged (30 ms)
    ✓ rejects negative tickets with 400 and leaves seats unchanged (29 ms)
    ✓ rejects fractional tickets with 400 and leaves seats unchanged (29 ms)
    ✓ rejects a numeric string tickets with 400 and leaves seats unchanged (30 ms)
    ✓ rejects null tickets with 400 and leaves seats unchanged (29 ms)
    ✓ rejects missing tickets with 400 and leaves seats unchanged (29 ms)
    ✓ rejects above the per-booking limit of 10 tickets with 400 and leaves seats unchanged (28 ms)
    ✓ rejects booking an event that has already started (33 ms)
    ✓ returns 404 for an unknown event (32 ms)
    ✓ requires authentication (26 ms)
    ✓ never oversells under concurrent requests (108 ms)
  GET /api/bookings/me
    ✓ returns only the caller's bookings, newest first, with event details (63 ms)
    ✓ keeps the price paid even if the ticket price changes later (45 ms)
    ✓ returns an empty list for a user with no bookings (28 ms)
    ✓ requires authentication (25 ms)
  POST /api/bookings/:id/cancel
    ✓ cancels the booking and returns its tickets to the event (46 ms)
    ✓ forbids cancelling someone else's booking, even for an admin (48 ms)
    ✓ rejects cancelling the same booking twice without returning seats twice (52 ms)
    ✓ returns seats only once when the same cancel is sent concurrently (51 ms)
    ✓ rejects cancelling once the event has started (29 ms)
    ✓ returns 404 for unknown booking 00000000-0000-0000-0000-000000000000 (24 ms)
    ✓ returns 404 for unknown booking nope (27 ms)
  deleting events that have bookings
    ✓ refuses to delete an upcoming event with confirmed bookings (34 ms)
    ✓ deletes an event whose bookings are all cancelled, together with those bookings (43 ms)
PASS tests/integration/auth.test.ts
  POST /api/auth/register
    ✓ creates a USER account and returns a token without exposing the password hash (103 ms)
    ✓ stores a bcrypt hash, never the plain password (19 ms)
    ✓ normalises the email to lower case and trims whitespace (13 ms)
    ✓ rejects a duplicate email regardless of case with 409 (84 ms)
    ✓ ignores a client-supplied role so nobody can self-register as ADMIN (14 ms)
    ✓ rejects missing name with 400 and points at the field (11 ms)
    ✓ rejects blank name with 400 and points at the field (10 ms)
    ✓ rejects name over 100 chars with 400 and points at the field (10 ms)
    ✓ rejects missing email with 400 and points at the field (10 ms)
    ✓ rejects invalid email with 400 and points at the field (10 ms)
    ✓ rejects missing password with 400 and points at the field (11 ms)
    ✓ rejects short password with 400 and points at the field (10 ms)
    ✓ rejects password without a digit with 400 and points at the field (11 ms)
    ✓ rejects password without a letter with 400 and points at the field (12 ms)
    ✓ rejects password over 72 chars with 400 and points at the field (10 ms)
    ✓ rejects non-string password with 400 and points at the field (10 ms)
  POST /api/auth/login
    ✓ returns a token and the user for valid credentials (24 ms)
    ✓ accepts the email in any case (17 ms)
    ✓ rejects a wrong password with a generic 401 (19 ms)
    ✓ rejects an unknown email with the same generic 401 (no account enumeration) (18 ms)
    ✓ rejects a missing password with 400 (15 ms)
  GET /api/auth/me (authentication middleware)
    ✓ returns the current user for a valid token (16 ms)
    ✓ rejects a request without a token (9 ms)
    ✓ rejects a non-bearer scheme (9 ms)
    ✓ rejects an empty bearer token (9 ms)
    ✓ rejects a garbage token (9 ms)
    ✓ rejects a token signed with a different secret (14 ms)
    ✓ rejects an expired token (15 ms)
    ✓ rejects an unsigned (alg "none") token (13 ms)
    ✓ rejects a valid token whose user no longer exists (16 ms)
PASS tests/integration/concurrency.test.ts
  seat inventory under concurrent load
    ✓ never oversells when many users request different ticket counts at once (197 ms)
    ✓ sells out exactly when demand exceeds supply by single tickets (156 ms)
    ✓ keeps the invariant when bookings and cancellations interleave (87 ms)
    ✓ keeps the invariant when an admin adds seats during a booking rush (95 ms)
    ✓ lets only one of many concurrent cancels of the same booking return seats (61 ms)
PASS tests/integration/idempotency.test.ts
  Idempotent booking (Idempotency-Key header)
    ✓ replays the original booking when the same key is sent again, without taking more seats (117 ms)
    ✓ treats different keys as different bookings (29 ms)
    ✓ scopes keys to the user, so two people can use the same key independently (28 ms)
    ✓ rejects reusing a key for a different request with 422 and changes nothing (28 ms)
    ✓ books exactly once when many identical requests race (118 ms)
    ✓ does not remember a key when the booking failed, so the same key can succeed later (30 ms)
    ✓ replays the booking in its current state, even after it was cancelled (31 ms)
    ✓ rejects a key that is empty with 400 (18 ms)
    ✓ rejects a key that is too long with 400 (17 ms)
    ✓ rejects a key that is full of unsafe characters with 400 (17 ms)
    ✓ still books normally without a key (27 ms)
PASS tests/integration/ticket-limit.test.ts
  Per-person ticket limit for one event
    ✓ is 10 tickets (95 ms)
    ✓ allows several bookings up to the limit in total (39 ms)
    ✓ rejects a booking that would take the person past the limit, and keeps the seats (27 ms)
    ✓ does not count cancelled bookings (22 ms)
    ✓ counts each event and each person separately (32 ms)
    ✓ holds under parallel requests from the same person (44 ms)
PASS tests/integration/change-password.test.ts
  POST /api/auth/change-password
    ✓ changes the password and returns a fresh token for the current session (107 ms)
    ✓ signs out other sessions that used the old password (25 ms)
    ✓ rejects a wrong current password with 400 and changes nothing (23 ms)
    ✓ rejects a new password equal to the current one (14 ms)
    ✓ applies the registration password rules to the new password (13 ms)
    ✓ requires a signed-in user (12 ms)
  POST /api/auth/change-password for protected demo accounts
    ✓ refuses with 403 for an account listed in PROTECTED_ACCOUNTS and keeps the old password (20 ms)
    ✓ still lets accounts that are not listed change their password (16 ms)
PASS tests/integration/stats.test.ts
  GET /api/admin/stats
    ✓ requires authentication (104 ms)
    ✓ is forbidden for regular users (20 ms)
    ✓ returns zeroed totals and no events when nothing exists (24 ms)
    ✓ reports seats sold, revenue and occupancy per event from confirmed bookings only (26 ms)
    ✓ aggregates totals across all events and counts only future ones as upcoming (27 ms)
    ✓ reports zero occupancy for an event with no capacity instead of dividing by zero (22 ms)
    ✓ orders events by date, soonest first (22 ms)
PASS tests/integration/attendees.test.ts
  GET /api/admin/events/:id/attendees
    ✓ lists confirmed bookings in booking order with the ticket total (122 ms)
    ✓ returns an empty list for an event nobody has booked (26 ms)
    ✓ exports a CSV that is safe to open in a spreadsheet (29 ms)
    ✓ rejects an unknown format with 400 (25 ms)
    ✓ returns 404 for an unknown event (23 ms)
    ✓ is for admins only (23 ms)
PASS tests/integration/docs.test.ts
  API documentation
    ✓ serves a valid OpenAPI 3 document at /api/openapi.json (103 ms)
    ✓ documents every public endpoint of the API (5 ms)
    ✓ serves interactive Swagger UI at /api/docs without needing a token (3 ms)
PASS tests/integration/calendar.test.ts
  GET /api/bookings/:id/calendar.ics
    ✓ downloads the booking as an iCalendar file named after the event code (106 ms)
    ✓ hides other people's bookings with 403 (20 ms)
    ✓ returns 404 for an unknown booking and 401 without a token (20 ms)
PASS tests/integration/security.test.ts
  security headers
    ✓ sets hardened HTTP headers on every response (3 ms)
  rate limiting
    ✓ throttles repeated auth attempts with a JSON 429 and standard RateLimit headers (60 ms)
    ✓ applies the auth limit to /api/auth/forgot-password, so reset links and current passwords cannot be brute forced (6 ms)
    ✓ applies the auth limit to /api/auth/reset-password, so reset links and current passwords cannot be brute forced (6 ms)
    ✓ applies the auth limit to /api/auth/change-password, so reset links and current passwords cannot be brute forced (4 ms)
    ✓ keeps the auth limit separate from the rest of the API (17 ms)
    ✓ applies a general limit to all API routes (5 ms)
    ✓ does not share counters between separately created apps (11 ms)
PASS tests/integration/static.test.ts
  serving the built website (single-service deploys)
    ✓ serves index.html at the root (10 ms)
    ✓ serves static assets with long-lived caching (1 ms)
    ✓ falls back to index.html for client-side routes (2 ms)
    ✓ keeps JSON 404s for unknown API routes (1 ms)
    ✓ still answers API requests (2 ms)
    ✓ returns 404 for a missing asset instead of the HTML shell (1 ms)
  without a static directory
    ✓ does not serve anything outside /api (2 ms)
PASS tests/integration/app.test.ts
  app basics
    ✓ GET /api/health reports the service is up (3 ms)
    ✓ returns a JSON 404 for unknown routes (2 ms)
    ✓ returns 400 with a clear error for malformed JSON bodies (4 ms)
    ✓ allows the configured frontend origin via CORS (1 ms)
PASS tests/unit/auth.service.test.ts
  AuthService.login
    ✓ still runs a password comparison for unknown emails, so response time does not reveal which emails exist (5 ms)
PASS tests/unit/requireRole.test.ts
  requireRole
    ✓ lets an admin through
    ✓ forbids a regular user
    ✓ rejects an unauthenticated request
PASS tests/unit/errorHandler.test.ts
  errorHandler
    ✓ maps HttpErrors to their status and message (3 ms)
    ✓ hides unexpected errors behind a generic 500 (3 ms)
    ✓ rejects oversized bodies with 413 (2 ms)
PASS tests/unit/csv.test.ts
  toCsv
    ✓ writes a header row and one CRLF-terminated row per record (1 ms)
    ✓ quotes fields containing commas, quotes or line breaks, doubling inner quotes
    ✓ neutralises "=SUM(A1)" so spreadsheets do not run it as a formula
    ✓ neutralises "+1" so spreadsheets do not run it as a formula (1 ms)
    ✓ neutralises "-1" so spreadsheets do not run it as a formula
    ✓ neutralises "@cmd" so spreadsheets do not run it as a formula
    ✓ neutralises "\tx" so spreadsheets do not run it as a formula
    ✓ neutralises "\rx" so spreadsheets do not run it as a formula
    ✓ leaves ordinary negative numbers alone when they are numbers, not text
PASS tests/unit/calendar.test.ts
  escapeIcsText
    ✓ escapes backslashes, semicolons, commas and newlines as RFC 5545 requires
  foldIcsLine
    ✓ leaves lines of 75 characters or fewer alone (1 ms)
    ✓ folds longer lines with CRLF and a leading space
    ✓ never splits a multi-byte character
  bookingToIcs
    ✓ builds a VCALENDAR with one event at the booked time and place (1 ms)
    ✓ marks a cancelled booking as cancelled (4 ms)
    ✓ escapes user-entered text so it cannot inject calendar properties
    ✓ says "1 ticket" in the singular (1 ms)
PASS tests/unit/env.test.ts
  env
    ✓ refuses to start without a JWT secret (3 ms)
    ✓ refuses a JWT secret shorter than 32 characters (1 ms)
    ✓ parses a comma-separated list of CORS origins
    ✓ defaults the port to 4000
    ✓ parses PROTECTED_ACCOUNTS as a lower-cased email list, empty by default (1 ms)
Test Suites: 21 passed, 21 total
Tests:       234 passed, 234 total
```
