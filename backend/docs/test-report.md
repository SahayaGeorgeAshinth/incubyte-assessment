# Backend test report

Generated 2026-12-12T22:23Z with `npm run test:coverage` against PostgreSQL 16.

```
Statements   : 98.84% ( 343/347 )
Branches     : 87.77% ( 79/90 )
Functions    : 100% ( 88/88 )
Lines        : 99.06% ( 317/320 )
Test Suites: 8 passed, 8 total
Tests:       134 passed, 134 total
```

## Test cases

```
PASS tests/integration/events.test.ts
  access control
    ✓ requires a token to list events (132 ms)
    ✓ forbids regular users from creating events (27 ms)
    ✓ forbids regular users from updating, deleting or adding seats (33 ms)
  role changes
    ✓ takes effect immediately: a demoted admin loses access even with an old token (22 ms)
  POST /api/events
    ✓ creates an event and returns it with numeric price and normalised code and category (23 ms)
    ✓ rejects a duplicate event code with a clear 409 (97 ms)
    ✓ treats event codes as case-insensitive when checking uniqueness (28 ms)
    ✓ rejects missing code with 400 (21 ms)
    ✓ rejects code with spaces inside with 400 (21 ms)
    ✓ rejects code too short with 400 (21 ms)
    ✓ rejects code too long with 400 (28 ms)
    ✓ rejects missing name with 400 (20 ms)
    ✓ rejects blank venue with 400 (19 ms)
    ✓ rejects unknown category with 400 (20 ms)
    ✓ rejects invalid date with 400 (19 ms)
    ✓ rejects date in the past with 400 (20 ms)
    ✓ rejects negative price with 400 (19 ms)
    ✓ rejects price with more than 2 decimals with 400 (19 ms)
    ✓ rejects price as a string with 400 (19 ms)
    ✓ rejects fractional seats with 400 (20 ms)
    ✓ rejects negative seats with 400 (20 ms)
    ✓ allows a free event (price 0) and an event with 0 seats (26 ms)
  GET /api/events
    ✓ lists only upcoming events, soonest first (24 ms)
    ✓ returns an empty list when there are no upcoming events (21 ms)
  GET /api/events/:id
    ✓ returns a single event (22 ms)
    ✓ returns 404 for unknown id 00000000-0000-0000-0000-000000000000 (20 ms)
    ✓ returns 404 for unknown id not-a-uuid (20 ms)
  PUT /api/events/:id
    ✓ updates only the provided fields (25 ms)
    ✓ allows keeping the event's own code (23 ms)
    ✓ rejects changing the code to one another event uses (25 ms)
    ✓ rejects an empty update (19 ms)
    ✓ rejects moving an event into the past (20 ms)
    ✓ returns 404 for an unknown event (20 ms)
  DELETE /api/events/:id
    ✓ deletes the event (24 ms)
    ✓ returns 404 for an unknown event (20 ms)
  POST /api/events/:id/add-seats
    ✓ increases seats available by the given amount (24 ms)
    ✓ rejects zero seats with 400 and leaves seats unchanged (22 ms)
    ✓ rejects negative seats with 400 and leaves seats unchanged (23 ms)
    ✓ rejects fractional seats with 400 and leaves seats unchanged (21 ms)
    ✓ rejects a string seats with 400 and leaves seats unchanged (20 ms)
    ✓ rejects too large seats with 400 and leaves seats unchanged (20 ms)
    ✓ rejects missing seats with 400 and leaves seats unchanged (20 ms)
    ✓ returns 404 for an unknown event (20 ms)
  GET /api/events/search
    ✓ matches name case-insensitively and partially, upcoming only (26 ms)
    ✓ filters by venue (26 ms)
    ✓ filters by category case-insensitively (25 ms)
    ✓ filters by an inclusive date range (26 ms)
    ✓ treats a date-only "to" as the end of that day (26 ms)
    ✓ filters by an inclusive price range (25 ms)
    ✓ combines filters (24 ms)
    ✓ includes past events when includePast=true (25 ms)
    ✓ returns all upcoming events when no filters are given (25 ms)
    ✓ returns an empty list when nothing matches (26 ms)
    ✓ ignores empty filter values, as sent by an untouched search form (25 ms)
    ✓ treats SQL wildcard characters in text filters literally (30 ms)
    ✓ rejects from after to with 400 (24 ms)
    ✓ rejects minPrice above maxPrice with 400 (23 ms)
    ✓ rejects an invalid date with 400 (23 ms)
    ✓ rejects a non-numeric price with 400 (22 ms)
    ✓ rejects a negative price with 400 (22 ms)
    ✓ rejects an unknown category with 400 (22 ms)
PASS tests/integration/bookings.test.ts
  POST /api/events/:id/book
    ✓ creates a confirmed booking, priced at the current ticket price, and decrements seats (148 ms)
    ✓ allows booking every remaining seat (31 ms)
    ✓ rejects more tickets than seats available with 409 and leaves seats unchanged (30 ms)
    ✓ rejects booking a sold-out event (26 ms)
    ✓ rejects zero tickets with 400 and leaves seats unchanged (27 ms)
    ✓ rejects negative tickets with 400 and leaves seats unchanged (29 ms)
    ✓ rejects fractional tickets with 400 and leaves seats unchanged (25 ms)
    ✓ rejects a numeric string tickets with 400 and leaves seats unchanged (29 ms)
    ✓ rejects null tickets with 400 and leaves seats unchanged (27 ms)
    ✓ rejects missing tickets with 400 and leaves seats unchanged (29 ms)
    ✓ rejects above the per-booking limit of 10 tickets with 400 and leaves seats unchanged (29 ms)
    ✓ rejects booking an event that has already started (27 ms)
    ✓ returns 404 for an unknown event (24 ms)
    ✓ requires authentication (21 ms)
    ✓ never oversells under concurrent requests (82 ms)
  GET /api/bookings/me
    ✓ returns only the caller's bookings, newest first, with event details (45 ms)
    ✓ keeps the price paid even if the ticket price changes later (33 ms)
    ✓ returns an empty list for a user with no bookings (23 ms)
    ✓ requires authentication (19 ms)
  POST /api/bookings/:id/cancel
    ✓ cancels the booking and returns its tickets to the event (36 ms)
    ✓ forbids cancelling someone else's booking, even for an admin (39 ms)
    ✓ rejects cancelling the same booking twice without returning seats twice (38 ms)
    ✓ returns seats only once when the same cancel is sent concurrently (37 ms)
    ✓ rejects cancelling once the event has started (27 ms)
    ✓ returns 404 for unknown booking 00000000-0000-0000-0000-000000000000 (23 ms)
    ✓ returns 404 for unknown booking nope (22 ms)
  deleting events that have bookings
    ✓ refuses to delete an upcoming event with confirmed bookings (32 ms)
    ✓ deletes an event whose bookings are all cancelled, together with those bookings (37 ms)
PASS tests/integration/auth.test.ts
  POST /api/auth/register
    ✓ creates a USER account and returns a token without exposing the password hash (98 ms)
    ✓ stores a bcrypt hash, never the plain password (14 ms)
    ✓ normalises the email to lower case and trims whitespace (13 ms)
    ✓ rejects a duplicate email regardless of case with 409 (71 ms)
    ✓ ignores a client-supplied role so nobody can self-register as ADMIN (12 ms)
    ✓ rejects missing name with 400 and points at the field (8 ms)
    ✓ rejects blank name with 400 and points at the field (8 ms)
    ✓ rejects name over 100 chars with 400 and points at the field (8 ms)
    ✓ rejects missing email with 400 and points at the field (7 ms)
    ✓ rejects invalid email with 400 and points at the field (8 ms)
    ✓ rejects missing password with 400 and points at the field (9 ms)
    ✓ rejects short password with 400 and points at the field (7 ms)
    ✓ rejects password without a digit with 400 and points at the field (14 ms)
    ✓ rejects password without a letter with 400 and points at the field (6 ms)
    ✓ rejects password over 72 chars with 400 and points at the field (7 ms)
    ✓ rejects non-string password with 400 and points at the field (7 ms)
  POST /api/auth/login
    ✓ returns a token and the user for valid credentials (15 ms)
    ✓ accepts the email in any case (13 ms)
    ✓ rejects a wrong password with a generic 401 (12 ms)
    ✓ rejects an unknown email with the same generic 401 (no account enumeration) (13 ms)
    ✓ rejects a missing password with 400 (12 ms)
  GET /api/auth/me (authentication middleware)
    ✓ returns the current user for a valid token (12 ms)
    ✓ rejects a request without a token (7 ms)
    ✓ rejects a non-bearer scheme (7 ms)
    ✓ rejects an empty bearer token (8 ms)
    ✓ rejects a garbage token (7 ms)
    ✓ rejects a token signed with a different secret (12 ms)
    ✓ rejects an expired token (11 ms)
    ✓ rejects an unsigned (alg "none") token (12 ms)
    ✓ rejects a valid token whose user no longer exists (14 ms)
PASS tests/integration/app.test.ts
  app basics
    ✓ GET /api/health reports the service is up (3 ms)
    ✓ returns a JSON 404 for unknown routes (1 ms)
    ✓ returns 400 with a clear error for malformed JSON bodies (9 ms)
    ✓ allows the configured frontend origin via CORS (1 ms)
PASS tests/unit/errorHandler.test.ts
  errorHandler
    ✓ maps HttpErrors to their status and message (2 ms)
    ✓ hides unexpected errors behind a generic 500 (2 ms)
    ✓ rejects oversized bodies with 413 (2 ms)
PASS tests/unit/auth.service.test.ts
  AuthService.login
    ✓ still runs a password comparison for unknown emails, so response time does not reveal which emails exist (3 ms)
PASS tests/unit/requireRole.test.ts
  requireRole
    ✓ lets an admin through (4 ms)
    ✓ forbids a regular user (1 ms)
    ✓ rejects an unauthenticated request
PASS tests/unit/env.test.ts
  env
    ✓ refuses to start without a JWT secret (2 ms)
    ✓ refuses a JWT secret shorter than 32 characters (1 ms)
    ✓ parses a comma-separated list of CORS origins
    ✓ defaults the port to 4000
Test Suites: 8 passed, 8 total
Tests:       134 passed, 134 total
```
