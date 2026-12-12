# Backend test report

Generated 2026-12-12T22:53Z with `npm run test:coverage` against PostgreSQL 16.

```
Statements   : 99.05% ( 419/423 )
Branches     : 89.18% ( 99/111 )
Functions    : 100% ( 114/114 )
Lines        : 99.21% ( 379/382 )
Test Suites: 12 passed, 12 total
Tests:       154 passed, 154 total
```

## Test cases

```
PASS tests/integration/events.test.ts
  access control
    ✓ requires a token to list events (282 ms)
    ✓ forbids regular users from creating events (30 ms)
    ✓ forbids regular users from updating, deleting or adding seats (41 ms)
  role changes
    ✓ takes effect immediately: a demoted admin loses access even with an old token (26 ms)
  POST /api/events
    ✓ creates an event and returns it with numeric price and normalised code and category (28 ms)
    ✓ rejects a duplicate event code with a clear 409 (99 ms)
    ✓ treats event codes as case-insensitive when checking uniqueness (41 ms)
    ✓ rejects missing code with 400 (33 ms)
    ✓ rejects code with spaces inside with 400 (32 ms)
    ✓ rejects code too short with 400 (28 ms)
    ✓ rejects code too long with 400 (23 ms)
    ✓ rejects missing name with 400 (24 ms)
    ✓ rejects blank venue with 400 (34 ms)
    ✓ rejects unknown category with 400 (38 ms)
    ✓ rejects invalid date with 400 (28 ms)
    ✓ rejects date in the past with 400 (29 ms)
    ✓ rejects negative price with 400 (28 ms)
    ✓ rejects price with more than 2 decimals with 400 (28 ms)
    ✓ rejects price as a string with 400 (30 ms)
    ✓ rejects fractional seats with 400 (27 ms)
    ✓ rejects negative seats with 400 (28 ms)
    ✓ allows a free event (price 0) and an event with 0 seats (28 ms)
  GET /api/events
    ✓ lists only upcoming events, soonest first (35 ms)
    ✓ returns an empty list when there are no upcoming events (28 ms)
  GET /api/events/:id
    ✓ returns a single event (32 ms)
    ✓ returns 404 for unknown id 00000000-0000-0000-0000-000000000000 (35 ms)
    ✓ returns 404 for unknown id not-a-uuid (31 ms)
  PUT /api/events/:id
    ✓ updates only the provided fields (38 ms)
    ✓ allows keeping the event's own code (35 ms)
    ✓ rejects changing the code to one another event uses (36 ms)
    ✓ rejects an empty update (30 ms)
    ✓ rejects moving an event into the past (33 ms)
    ✓ returns 404 for an unknown event (28 ms)
  DELETE /api/events/:id
    ✓ deletes the event (36 ms)
    ✓ returns 404 for an unknown event (30 ms)
  POST /api/events/:id/add-seats
    ✓ increases seats available by the given amount (31 ms)
    ✓ rejects zero seats with 400 and leaves seats unchanged (28 ms)
    ✓ rejects negative seats with 400 and leaves seats unchanged (33 ms)
    ✓ rejects fractional seats with 400 and leaves seats unchanged (94 ms)
    ✓ rejects a string seats with 400 and leaves seats unchanged (36 ms)
    ✓ rejects too large seats with 400 and leaves seats unchanged (29 ms)
    ✓ rejects missing seats with 400 and leaves seats unchanged (28 ms)
    ✓ returns 404 for an unknown event (27 ms)
  GET /api/events/search
    ✓ matches name case-insensitively and partially, upcoming only (42 ms)
    ✓ filters by venue (33 ms)
    ✓ filters by category case-insensitively (27 ms)
    ✓ filters by an inclusive date range (27 ms)
    ✓ treats a date-only "to" as the end of that day (28 ms)
    ✓ filters by an inclusive price range (27 ms)
    ✓ combines filters (26 ms)
    ✓ includes past events when includePast=true (27 ms)
    ✓ returns all upcoming events when no filters are given (29 ms)
    ✓ returns an empty list when nothing matches (32 ms)
    ✓ ignores empty filter values, as sent by an untouched search form (32 ms)
    ✓ treats SQL wildcard characters in text filters literally (37 ms)
    ✓ rejects from after to with 400 (28 ms)
    ✓ rejects minPrice above maxPrice with 400 (29 ms)
    ✓ rejects an invalid date with 400 (29 ms)
    ✓ rejects a non-numeric price with 400 (33 ms)
    ✓ rejects a negative price with 400 (24 ms)
    ✓ rejects an unknown category with 400 (23 ms)
PASS tests/integration/bookings.test.ts
  POST /api/events/:id/book
    ✓ creates a confirmed booking, priced at the current ticket price, and decrements seats (151 ms)
    ✓ allows booking every remaining seat (33 ms)
    ✓ rejects more tickets than seats available with 409 and leaves seats unchanged (30 ms)
    ✓ rejects booking a sold-out event (27 ms)
    ✓ rejects zero tickets with 400 and leaves seats unchanged (29 ms)
    ✓ rejects negative tickets with 400 and leaves seats unchanged (29 ms)
    ✓ rejects fractional tickets with 400 and leaves seats unchanged (40 ms)
    ✓ rejects a numeric string tickets with 400 and leaves seats unchanged (34 ms)
    ✓ rejects null tickets with 400 and leaves seats unchanged (38 ms)
    ✓ rejects missing tickets with 400 and leaves seats unchanged (37 ms)
    ✓ rejects above the per-booking limit of 10 tickets with 400 and leaves seats unchanged (36 ms)
    ✓ rejects booking an event that has already started (34 ms)
    ✓ returns 404 for an unknown event (31 ms)
    ✓ requires authentication (26 ms)
    ✓ never oversells under concurrent requests (99 ms)
  GET /api/bookings/me
    ✓ returns only the caller's bookings, newest first, with event details (57 ms)
    ✓ keeps the price paid even if the ticket price changes later (42 ms)
    ✓ returns an empty list for a user with no bookings (25 ms)
    ✓ requires authentication (22 ms)
  POST /api/bookings/:id/cancel
    ✓ cancels the booking and returns its tickets to the event (42 ms)
    ✓ forbids cancelling someone else's booking, even for an admin (41 ms)
    ✓ rejects cancelling the same booking twice without returning seats twice (56 ms)
    ✓ returns seats only once when the same cancel is sent concurrently (53 ms)
    ✓ rejects cancelling once the event has started (35 ms)
    ✓ returns 404 for unknown booking 00000000-0000-0000-0000-000000000000 (27 ms)
    ✓ returns 404 for unknown booking nope (27 ms)
  deleting events that have bookings
    ✓ refuses to delete an upcoming event with confirmed bookings (35 ms)
    ✓ deletes an event whose bookings are all cancelled, together with those bookings (52 ms)
PASS tests/integration/concurrency.test.ts
  seat inventory under concurrent load
    ✓ never oversells when many users request different ticket counts at once (232 ms)
    ✓ sells out exactly when demand exceeds supply by single tickets (166 ms)
    ✓ keeps the invariant when bookings and cancellations interleave (109 ms)
    ✓ keeps the invariant when an admin adds seats during a booking rush (114 ms)
    ✓ lets only one of many concurrent cancels of the same booking return seats (90 ms)
PASS tests/integration/auth.test.ts
  POST /api/auth/register
    ✓ creates a USER account and returns a token without exposing the password hash (114 ms)
    ✓ stores a bcrypt hash, never the plain password (14 ms)
    ✓ normalises the email to lower case and trims whitespace (11 ms)
    ✓ rejects a duplicate email regardless of case with 409 (77 ms)
    ✓ ignores a client-supplied role so nobody can self-register as ADMIN (16 ms)
    ✓ rejects missing name with 400 and points at the field (14 ms)
    ✓ rejects blank name with 400 and points at the field (10 ms)
    ✓ rejects name over 100 chars with 400 and points at the field (10 ms)
    ✓ rejects missing email with 400 and points at the field (11 ms)
    ✓ rejects invalid email with 400 and points at the field (11 ms)
    ✓ rejects missing password with 400 and points at the field (9 ms)
    ✓ rejects short password with 400 and points at the field (9 ms)
    ✓ rejects password without a digit with 400 and points at the field (8 ms)
    ✓ rejects password without a letter with 400 and points at the field (8 ms)
    ✓ rejects password over 72 chars with 400 and points at the field (8 ms)
    ✓ rejects non-string password with 400 and points at the field (8 ms)
  POST /api/auth/login
    ✓ returns a token and the user for valid credentials (15 ms)
    ✓ accepts the email in any case (16 ms)
    ✓ rejects a wrong password with a generic 401 (16 ms)
    ✓ rejects an unknown email with the same generic 401 (no account enumeration) (16 ms)
    ✓ rejects a missing password with 400 (19 ms)
  GET /api/auth/me (authentication middleware)
    ✓ returns the current user for a valid token (15 ms)
    ✓ rejects a request without a token (7 ms)
    ✓ rejects a non-bearer scheme (7 ms)
    ✓ rejects an empty bearer token (7 ms)
    ✓ rejects a garbage token (7 ms)
    ✓ rejects a token signed with a different secret (12 ms)
    ✓ rejects an expired token (13 ms)
    ✓ rejects an unsigned (alg "none") token (13 ms)
    ✓ rejects a valid token whose user no longer exists (19 ms)
PASS tests/integration/stats.test.ts
  GET /api/admin/stats
    ✓ requires authentication (145 ms)
    ✓ is forbidden for regular users (24 ms)
    ✓ returns zeroed totals and no events when nothing exists (31 ms)
    ✓ reports seats sold, revenue and occupancy per event from confirmed bookings only (34 ms)
    ✓ aggregates totals across all events and counts only future ones as upcoming (33 ms)
    ✓ reports zero occupancy for an event with no capacity instead of dividing by zero (29 ms)
    ✓ orders events by date, soonest first (29 ms)
PASS tests/integration/docs.test.ts
  API documentation
    ✓ serves a valid OpenAPI 3 document at /api/openapi.json (116 ms)
    ✓ documents every public endpoint of the API (5 ms)
    ✓ serves interactive Swagger UI at /api/docs without needing a token (3 ms)
PASS tests/integration/security.test.ts
  security headers
    ✓ sets hardened HTTP headers on every response (5 ms)
  rate limiting
    ✓ throttles repeated auth attempts with a JSON 429 and standard RateLimit headers (68 ms)
    ✓ keeps the auth limit separate from the rest of the API (10 ms)
    ✓ applies a general limit to all API routes (6 ms)
    ✓ does not share counters between separately created apps (23 ms)
PASS tests/integration/app.test.ts
  app basics
    ✓ GET /api/health reports the service is up (9 ms)
    ✓ returns a JSON 404 for unknown routes (6 ms)
    ✓ returns 400 with a clear error for malformed JSON bodies (4 ms)
    ✓ allows the configured frontend origin via CORS (2 ms)
PASS tests/unit/auth.service.test.ts
  AuthService.login
    ✓ still runs a password comparison for unknown emails, so response time does not reveal which emails exist (4 ms)
PASS tests/unit/errorHandler.test.ts
  errorHandler
    ✓ maps HttpErrors to their status and message (9 ms)
    ✓ hides unexpected errors behind a generic 500 (2 ms)
    ✓ rejects oversized bodies with 413 (3 ms)
PASS tests/unit/env.test.ts
  env
    ✓ refuses to start without a JWT secret (4 ms)
    ✓ refuses a JWT secret shorter than 32 characters
    ✓ parses a comma-separated list of CORS origins (1 ms)
    ✓ defaults the port to 4000
PASS tests/unit/requireRole.test.ts
  requireRole
    ✓ lets an admin through (1 ms)
    ✓ forbids a regular user (1 ms)
    ✓ rejects an unauthenticated request
Test Suites: 12 passed, 12 total
Tests:       154 passed, 154 total
```
