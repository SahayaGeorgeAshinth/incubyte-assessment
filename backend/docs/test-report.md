# Backend test report

Generated 2026-12-13T10:51Z with `npm run test:coverage` against PostgreSQL 16.

```
Statements   : 98.08% ( 973/992 )
Branches     : 90.06% ( 299/332 )
Functions    : 99.17% ( 240/242 )
Lines        : 98.53% ( 873/886 )
Test Suites: 27 passed, 27 total
Tests:       332 passed, 332 total
```

## Test cases

```
PASS tests/integration/waitlist.test.ts
  ✓ booking a ticket takes you off that event’s waitlist (52 ms)
  ✓ shows admins how many people are waiting for each event (77 ms)
  ✓ stops counting a waitlist once its event has started (61 ms)
  POST /api/events/:id/waitlist
    ✓ puts people on a sold-out event’s waitlist in the order they joined (283 ms)
    ✓ is safe to repeat: joining again keeps your place (98 ms)
    ✓ sends people to book instead while seats are left (56 ms)
    ✓ refuses cancelled, started and unknown events (88 ms)
    ✓ refuses someone who already holds the most tickets allowed (48 ms)
    ✓ needs a signed-in user (41 ms)
  DELETE /api/events/:id/waitlist
    ✓ takes you off the list and moves the people behind you up (73 ms)
  GET /api/waitlist/me
    ✓ lists your waitlist places with the event and your position (66 ms)
    ✓ leaves events that have already started off your list (59 ms)
  when seats free up
    ✓ tells everyone waiting when a guest cancels, and clears the list (75 ms)
    ✓ tells everyone waiting when an admin adds seats (62 ms)
    ✓ tells everyone waiting when an admin raises the seat count by editing the event (61 ms)
    ✓ keeps people waiting when an edit leaves the event sold out (58 ms)
    ✓ tells waiting people when the event is cancelled instead (60 ms)
    ✓ still cancels the booking when a notice cannot be delivered (65 ms)
PASS tests/integration/events.test.ts
  access control
    ✓ requires a token to list events (158 ms)
    ✓ forbids regular users from creating events (32 ms)
    ✓ forbids regular users from updating, deleting or adding seats (41 ms)
  role changes
    ✓ takes effect immediately: a demoted admin loses access even with an old token (34 ms)
  POST /api/events
    ✓ creates an event and returns it with numeric price and normalised code and category (40 ms)
    ✓ rejects a duplicate event code with a clear 409 (120 ms)
    ✓ treats event codes as case-insensitive when checking uniqueness (39 ms)
    ✓ rejects missing code with 400 (32 ms)
    ✓ rejects code with spaces inside with 400 (31 ms)
    ✓ rejects code too short with 400 (32 ms)
    ✓ rejects code too long with 400 (30 ms)
    ✓ rejects missing name with 400 (29 ms)
    ✓ rejects blank venue with 400 (32 ms)
    ✓ rejects unknown category with 400 (31 ms)
    ✓ rejects invalid date with 400 (34 ms)
    ✓ rejects date in the past with 400 (30 ms)
    ✓ rejects negative price with 400 (29 ms)
    ✓ rejects price with more than 2 decimals with 400 (29 ms)
    ✓ rejects price as a string with 400 (29 ms)
    ✓ rejects fractional seats with 400 (30 ms)
    ✓ rejects negative seats with 400 (31 ms)
    ✓ allows a free event (price 0) and an event with 0 seats (30 ms)
  GET /api/events
    ✓ lists only upcoming events, soonest first (33 ms)
    ✓ returns an empty list when there are no upcoming events (29 ms)
  GET /api/events/:id
    ✓ returns a single event (30 ms)
    ✓ returns 404 for unknown id 00000000-0000-0000-0000-000000000000 (30 ms)
    ✓ returns 404 for unknown id not-a-uuid (30 ms)
  PUT /api/events/:id
    ✓ updates only the provided fields (34 ms)
    ✓ allows keeping the event's own code (34 ms)
    ✓ rejects changing the code to one another event uses (34 ms)
    ✓ rejects an empty update (32 ms)
    ✓ rejects moving an event into the past (27 ms)
    ✓ returns 404 for an unknown event (27 ms)
  DELETE /api/events/:id
    ✓ deletes the event (33 ms)
    ✓ returns 404 for an unknown event (27 ms)
  POST /api/events/:id/add-seats
    ✓ increases seats available by the given amount (33 ms)
    ✓ rejects zero seats with 400 and leaves seats unchanged (28 ms)
    ✓ rejects negative seats with 400 and leaves seats unchanged (29 ms)
    ✓ rejects fractional seats with 400 and leaves seats unchanged (29 ms)
    ✓ rejects a string seats with 400 and leaves seats unchanged (30 ms)
    ✓ rejects too large seats with 400 and leaves seats unchanged (28 ms)
    ✓ rejects missing seats with 400 and leaves seats unchanged (28 ms)
    ✓ refuses to push an event past 1,000,000 seats with 409 and leaves seats unchanged (33 ms)
    ✓ allows reaching exactly 1,000,000 seats (33 ms)
    ✓ refuses to add seats to an event that has already started (34 ms)
    ✓ returns 404 for an unknown event (30 ms)
  GET /api/events/search
    ✓ matches name case-insensitively and partially, upcoming only (37 ms)
    ✓ filters by venue (37 ms)
    ✓ filters by category case-insensitively (34 ms)
    ✓ filters by an inclusive date range (34 ms)
    ✓ treats a date-only "to" as the end of that day (33 ms)
    ✓ filters by an inclusive price range (34 ms)
    ✓ combines filters (35 ms)
    ✓ includes past events when includePast=true (33 ms)
    ✓ returns all upcoming events when no filters are given (35 ms)
    ✓ returns an empty list when nothing matches (34 ms)
    ✓ ignores empty filter values, as sent by an untouched search form (34 ms)
    ✓ treats SQL wildcard characters in text filters literally (38 ms)
    ✓ rejects from after to with 400 (32 ms)
    ✓ rejects minPrice above maxPrice with 400 (38 ms)
    ✓ rejects an invalid date with 400 (33 ms)
    ✓ rejects a non-numeric price with 400 (33 ms)
    ✓ rejects a negative price with 400 (32 ms)
    ✓ rejects an unknown category with 400 (35 ms)
PASS tests/integration/bookings.test.ts
  POST /api/events/:id/book
    ✓ creates a confirmed booking, priced at the current ticket price, and decrements seats (171 ms)
    ✓ allows booking every remaining seat (43 ms)
    ✓ rejects more tickets than seats available with 409 and leaves seats unchanged (39 ms)
    ✓ rejects booking a sold-out event (35 ms)
    ✓ rejects zero tickets with 400 and leaves seats unchanged (41 ms)
    ✓ rejects negative tickets with 400 and leaves seats unchanged (36 ms)
    ✓ rejects fractional tickets with 400 and leaves seats unchanged (35 ms)
    ✓ rejects a numeric string tickets with 400 and leaves seats unchanged (37 ms)
    ✓ rejects null tickets with 400 and leaves seats unchanged (34 ms)
    ✓ rejects missing tickets with 400 and leaves seats unchanged (35 ms)
    ✓ rejects above the per-booking limit of 10 tickets with 400 and leaves seats unchanged (36 ms)
    ✓ rejects booking an event that has already started (36 ms)
    ✓ returns 404 for an unknown event (33 ms)
    ✓ requires authentication (32 ms)
    ✓ never oversells under concurrent requests (133 ms)
  GET /api/bookings/me
    ✓ returns only the caller's bookings, newest first, with event details (69 ms)
    ✓ keeps the price paid even if the ticket price changes later (58 ms)
    ✓ returns an empty list for a user with no bookings (36 ms)
    ✓ requires authentication (35 ms)
  POST /api/bookings/:id/cancel
    ✓ cancels the booking and returns its tickets to the event (53 ms)
    ✓ forbids cancelling someone else's booking, even for an admin (51 ms)
    ✓ rejects cancelling the same booking twice without returning seats twice (56 ms)
    ✓ returns seats only once when the same cancel is sent concurrently (63 ms)
    ✓ rejects cancelling once the event has started (40 ms)
    ✓ returns 404 for unknown booking 00000000-0000-0000-0000-000000000000 (38 ms)
    ✓ returns 404 for unknown booking nope (42 ms)
  deleting events that have bookings
    ✓ refuses to delete an upcoming event with confirmed bookings (47 ms)
    ✓ deletes an event whose bookings are all cancelled, together with those bookings (57 ms)
PASS tests/integration/check-in.test.ts
  POST /api/admin/events/:id/check-in
    ✓ checks in a ticket from its QR code and reports the door count (193 ms)
    ✓ accepts the bare booking id, any letter case and surrounding spaces (40 ms)
    ✓ accepts the 8-character reference printed on the ticket (59 ms)
    ✓ asks for the full code when a short reference matches more than one booking (87 ms)
    ✓ reports a second scan of the same ticket without checking it in again (51 ms)
    ✓ lets exactly one of several simultaneous scans check the ticket in (78 ms)
    ✓ refuses a cancelled booking (38 ms)
    ✓ refuses a ticket for a different event and names that event (36 ms)
    ✓ does not find a reference that belongs to another event (36 ms)
    ✓ returns 404 for a well-formed code that matches no booking (33 ms)
    ✓ rejects an empty code with 400 (29 ms)
    ✓ rejects a missing code with 400 (27 ms)
    ✓ rejects a code that is not text with 400 (29 ms)
    ✓ rejects a QR code from somewhere else with 400 (34 ms)
    ✓ rejects a reference that is too short with 400 (34 ms)
    ✓ rejects an absurdly long code with 400 (32 ms)
    ✓ closes check-in a day after the event starts (37 ms)
    ✓ still allows check-in after the doors open and the event has started (33 ms)
    ✓ returns 404 for an unknown event (27 ms)
    ✓ is for admins only (35 ms)
  DELETE /api/admin/events/:id/check-in/:bookingId
    ✓ undoes a check-in made by mistake (55 ms)
    ✓ is harmless for a ticket that was never checked in (37 ms)
    ✓ returns 404 for a booking of another event or no booking at all (44 ms)
    ✓ returns 404 for an unknown event (26 ms)
    ✓ counts nothing for an event whose only booking was cancelled (42 ms)
    ✓ is for admins only (40 ms)
  check-in and the rest of the app
    ✓ stops a checked-in booking from being cancelled, so its seats are not resold (49 ms)
    ✓ lets a cancel and a scan that arrive together never both succeed (163 ms)
    ✓ shows the check-in time on the guest’s own booking (44 ms)
    ✓ marks who has arrived on the attendee list and in its CSV (51 ms)
PASS tests/integration/promo-codes.test.ts
  admin promo codes
    ✓ creates a code in capitals and lists it with its usage (167 ms)
    ✓ refuses a code that already exists, whatever its case (109 ms)
    ✓ validates {"code":"AB","percentOff":10} (40 ms)
    ✓ validates {"code":"NO SPACES","percentOff":10} (33 ms)
    ✓ validates {"code":"ZERO","percentOff":0} (32 ms)
    ✓ validates {"code":"TOOMUCH","percentOff":101} (31 ms)
    ✓ validates {"code":"HALF","percentOff":12.5} (31 ms)
    ✓ validates {"code":"NONE","percentOff":10,"maxUses":0} (31 ms)
    ✓ validates {"code":"OLD","percentOff":10,"expiresAt":"2026-12-12T10:51:07.487Z"} (32 ms)
    ✓ refuses a code for an unknown event (31 ms)
    ✓ switches a code off, after which it no longer works (60 ms)
    ✓ is for admins only (36 ms)
  using a promo code
    ✓ previews the discount before booking, rounded to the paisa (40 ms)
    ✓ does not preview a discount for an event that cannot be booked (47 ms)
    ✓ charges the discounted total, records the code and counts a use (50 ms)
    ✓ books at full price without a code, and shows no discount (61 ms)
    ✓ can make tickets free (46 ms)
    ✓ refuses a bad code and leaves the seats unsold (111 ms)
    ✓ gives the last use of a code to exactly one of two people booking at once (60 ms)
    ✓ replays a retried booking with the same code, and refuses the key for a different code (59 ms)
    ✓ counts discounted totals as revenue on the sales dashboard (58 ms)
PASS tests/integration/cancel-event.test.ts
  POST /api/events/:id/cancel
    ✓ cancels the event and every confirmed booking, and returns the seats (191 ms)
    ✓ tells each affected guest once, with the reason (43 ms)
    ✓ works without a reason, and treats a blank reason as none (43 ms)
    ✓ keeps the reason on one line, so it reads cleanly in notices and logs (40 ms)
    ✓ rejects a reason over 500 characters (34 ms)
    ✓ refuses to cancel twice, an event that has started, or an unknown event (59 ms)
    ✓ is for admins only (37 ms)
  a cancelled event
    ✓ drops out of the listing and search, but can still be opened (59 ms)
    ✓ cannot be booked (48 ms)
    ✓ cannot be edited, given more seats or checked in, but can be deleted (66 ms)
    ✓ shows on the guest's bookings with the organiser's reason (53 ms)
    ✓ is not counted as upcoming on the sales dashboard (63 ms)
  cancelling while people are booking
    ✓ never leaves a confirmed booking on a cancelled event (150 ms)
PASS tests/integration/concurrency.test.ts
  seat inventory under concurrent load
    ✓ never oversells when many users request different ticket counts at once (280 ms)
    ✓ sells out exactly when demand exceeds supply by single tickets (207 ms)
    ✓ keeps the invariant when bookings and cancellations interleave (115 ms)
    ✓ keeps the invariant when an admin adds seats during a booking rush (153 ms)
    ✓ lets only one of many concurrent cancels of the same booking return seats (84 ms)
PASS tests/integration/auth.test.ts
  POST /api/auth/register
    ✓ creates a USER account and returns a token without exposing the password hash (141 ms)
    ✓ stores a bcrypt hash, never the plain password (19 ms)
    ✓ normalises the email to lower case and trims whitespace (16 ms)
    ✓ rejects a duplicate email regardless of case with 409 (92 ms)
    ✓ ignores a client-supplied role so nobody can self-register as ADMIN (17 ms)
    ✓ rejects missing name with 400 and points at the field (15 ms)
    ✓ rejects blank name with 400 and points at the field (13 ms)
    ✓ rejects name over 100 chars with 400 and points at the field (13 ms)
    ✓ rejects missing email with 400 and points at the field (12 ms)
    ✓ rejects invalid email with 400 and points at the field (12 ms)
    ✓ rejects missing password with 400 and points at the field (13 ms)
    ✓ rejects short password with 400 and points at the field (13 ms)
    ✓ rejects password without a digit with 400 and points at the field (13 ms)
    ✓ rejects password without a letter with 400 and points at the field (13 ms)
    ✓ rejects password over 72 chars with 400 and points at the field (14 ms)
    ✓ rejects non-string password with 400 and points at the field (13 ms)
  POST /api/auth/login
    ✓ returns a token and the user for valid credentials (20 ms)
    ✓ accepts the email in any case (20 ms)
    ✓ rejects a wrong password with a generic 401 (20 ms)
    ✓ rejects an unknown email with the same generic 401 (no account enumeration) (25 ms)
    ✓ rejects a missing password with 400 (16 ms)
  GET /api/auth/me (authentication middleware)
    ✓ returns the current user for a valid token (19 ms)
    ✓ rejects a request without a token (14 ms)
    ✓ rejects a non-bearer scheme (11 ms)
    ✓ rejects an empty bearer token (11 ms)
    ✓ rejects a garbage token (11 ms)
    ✓ rejects a token signed with a different secret (19 ms)
    ✓ rejects an expired token (17 ms)
    ✓ rejects an unsigned (alg "none") token (18 ms)
    ✓ rejects a valid token whose user no longer exists (19 ms)
PASS tests/integration/idempotency.test.ts
  Idempotent booking (Idempotency-Key header)
    ✓ replays the original booking when the same key is sent again, without taking more seats (175 ms)
    ✓ treats different keys as different bookings (44 ms)
    ✓ scopes keys to the user, so two people can use the same key independently (44 ms)
    ✓ rejects reusing a key for a different request with 422 and changes nothing (46 ms)
    ✓ books exactly once when many identical requests race (154 ms)
    ✓ does not remember a key when the booking failed, so the same key can succeed later (44 ms)
    ✓ replays the booking in its current state, even after it was cancelled (53 ms)
    ✓ rejects a key that is empty with 400 (26 ms)
    ✓ rejects a key that is too long with 400 (25 ms)
    ✓ rejects a key that is full of unsafe characters with 400 (27 ms)
    ✓ still books normally without a key (43 ms)
PASS tests/integration/password-reset.test.ts
  POST /api/auth/forgot-password
    ✓ sends a single-use reset link for a known email and answers generically (163 ms)
    ✓ gives the same answer for an unknown email and sends nothing, so accounts cannot be discovered (29 ms)
    ✓ stores only a hash of the token, never the token itself (23 ms)
    ✓ rejects an invalid email with 400 (19 ms)
  POST /api/auth/reset-password
    ✓ sets the new password, so the old one stops working (41 ms)
    ✓ signs out every existing session of the account (34 ms)
    ✓ works only once (41 ms)
    ✓ lets exactly one of several simultaneous uses of the same link succeed (43 ms)
    ✓ rejects an expired link (32 ms)
    ✓ invalidates older links when a new one is requested (40 ms)
    ✓ rejects a made-up token (22 ms)
    ✓ applies the same password rules as registration and keeps the link usable (29 ms)
    ✓ cannot be used to take over a different account (39 ms)
  reset link delivery
    ✓ still answers 202 when delivery fails, and logs the failure without the link (28 ms)
    ✓ the default notifier writes the link to the server log (18 ms)
PASS tests/integration/ticket-limit.test.ts
  Per-person ticket limit for one event
    ✓ is 10 tickets (153 ms)
    ✓ allows several bookings up to the limit in total (46 ms)
    ✓ rejects a booking that would take the person past the limit, and keeps the seats (39 ms)
    ✓ does not count cancelled bookings (37 ms)
    ✓ counts each event and each person separately (50 ms)
    ✓ holds under parallel requests from the same person (68 ms)
PASS tests/integration/attendees.test.ts
  GET /api/admin/events/:id/attendees
    ✓ lists confirmed bookings in booking order with the ticket total (170 ms)
    ✓ returns an empty list for an event nobody has booked (33 ms)
    ✓ exports a CSV that is safe to open in a spreadsheet (35 ms)
    ✓ rejects an unknown format with 400 (30 ms)
    ✓ returns 404 for an unknown event (30 ms)
    ✓ is for admins only (32 ms)
PASS tests/integration/stats.test.ts
  GET /api/admin/stats
    ✓ requires authentication (159 ms)
    ✓ is forbidden for regular users (33 ms)
    ✓ returns zeroed totals and no events when nothing exists (46 ms)
    ✓ reports seats sold, revenue and occupancy per event from confirmed bookings only (38 ms)
    ✓ aggregates totals across all events and counts only future ones as upcoming (35 ms)
    ✓ reports zero occupancy for an event with no capacity instead of dividing by zero (31 ms)
    ✓ orders events by date, soonest first (32 ms)
PASS tests/integration/change-password.test.ts
  POST /api/auth/change-password
    ✓ changes the password and returns a fresh token for the current session (165 ms)
    ✓ signs out other sessions that used the old password (34 ms)
    ✓ rejects a wrong current password with 400 and changes nothing (31 ms)
    ✓ rejects a new password equal to the current one (23 ms)
    ✓ applies the registration password rules to the new password (21 ms)
    ✓ requires a signed-in user (18 ms)
  POST /api/auth/change-password for protected demo accounts
    ✓ refuses with 403 for an account listed in PROTECTED_ACCOUNTS and keeps the old password (27 ms)
    ✓ still lets accounts that are not listed change their password (27 ms)
PASS tests/integration/calendar.test.ts
  GET /api/bookings/:id/calendar.ics
    ✓ downloads the booking as an iCalendar file named after the event code (165 ms)
    ✓ hides other people's bookings with 403 (30 ms)
    ✓ returns 404 for an unknown booking and 401 without a token (29 ms)
PASS tests/integration/docs.test.ts
  API documentation
    ✓ serves a valid OpenAPI 3 document at /api/openapi.json (144 ms)
    ✓ documents every public endpoint of the API (5 ms)
    ✓ serves interactive Swagger UI at /api/docs without needing a token (3 ms)
PASS tests/integration/security.test.ts
  security headers
    ✓ sets hardened HTTP headers on every response (4 ms)
  rate limiting
    ✓ throttles repeated auth attempts with a JSON 429 and standard RateLimit headers (85 ms)
    ✓ applies the auth limit to /api/auth/forgot-password, so reset links and current passwords cannot be brute forced (16 ms)
    ✓ applies the auth limit to /api/auth/reset-password, so reset links and current passwords cannot be brute forced (6 ms)
    ✓ applies the auth limit to /api/auth/change-password, so reset links and current passwords cannot be brute forced (6 ms)
    ✓ keeps the auth limit separate from the rest of the API (10 ms)
    ✓ applies a general limit to all API routes (6 ms)
    ✓ does not share counters between separately created apps (16 ms)
PASS tests/integration/static.test.ts
  serving the built website (single-service deploys)
    ✓ serves index.html at the root (8 ms)
    ✓ serves static assets with long-lived caching (8 ms)
    ✓ falls back to index.html for client-side routes (2 ms)
    ✓ keeps JSON 404s for unknown API routes (3 ms)
    ✓ still answers API requests (1 ms)
    ✓ returns 404 for a missing asset instead of the HTML shell (2 ms)
  without a static directory
    ✓ does not serve anything outside /api (4 ms)
PASS tests/integration/app.test.ts
  app basics
    ✓ GET /api/health reports the service is up (3 ms)
    ✓ tags every API response with a request ID the browser can read (3 ms)
    ✓ returns a JSON 404 for unknown routes (1 ms)
    ✓ returns 400 with a clear error for malformed JSON bodies (5 ms)
    ✓ allows the configured frontend origin via CORS (1 ms)
PASS tests/unit/requestId.test.ts
  requestId middleware
    ✓ gives every response a fresh request ID when the client sends none (6 ms)
    ✓ makes the ID available to later handlers (2 ms)
    ✓ keeps a safe ID sent by a proxy or client so logs can be joined up (2 ms)
    ✓ replaces an unsafe incoming ID (too long) with a fresh one (2 ms)
    ✓ replaces an unsafe incoming ID (markup) with a fresh one (2 ms)
    ✓ replaces an unsafe incoming ID (spaces) with a fresh one (2 ms)
    ✓ replaces an unsafe incoming ID (empty) with a fresh one (2 ms)
PASS tests/unit/errorHandler.test.ts
  errorHandler
    ✓ maps HttpErrors to their status and message (8 ms)
    ✓ hides unexpected errors behind a generic 500 (7 ms)
    ✓ rejects oversized bodies with 413 (2 ms)
    with request IDs
      ✓ tells the user the request ID on an unexpected error so support can find it (2 ms)
      ✓ logs the unexpected error once, with the request ID, method and path (2 ms)
      ✓ does not log expected HTTP errors (2 ms)
PASS tests/unit/shutdown.test.ts
  graceful shutdown
    ✓ stops taking requests, lets open ones finish, then closes the database and exits cleanly (2 ms)
    ✓ ignores a second signal while already shutting down
    ✓ gives up and exits with an error if open requests do not finish in time (3 ms)
    ✓ still closes the database and exits with an error if the server fails to close
    ✓ exits with an error if the database fails to disconnect (1 ms)
PASS tests/unit/auth.service.test.ts
  AuthService.login
    ✓ still runs a password comparison for unknown emails, so response time does not reveal which emails exist (6 ms)
PASS tests/unit/calendar.test.ts
  escapeIcsText
    ✓ escapes backslashes, semicolons, commas and newlines as RFC 5545 requires (1 ms)
  foldIcsLine
    ✓ leaves lines of 75 characters or fewer alone
    ✓ folds longer lines with CRLF and a leading space
    ✓ never splits a multi-byte character
  bookingToIcs
    ✓ builds a VCALENDAR with one event at the booked time and place (1 ms)
    ✓ marks a cancelled booking as cancelled (1 ms)
    ✓ escapes user-entered text so it cannot inject calendar properties
    ✓ says "1 ticket" in the singular (1 ms)
PASS tests/unit/csv.test.ts
  toCsv
    ✓ writes a header row and one CRLF-terminated row per record
    ✓ quotes fields containing commas, quotes or line breaks, doubling inner quotes (1 ms)
    ✓ neutralises "=SUM(A1)" so spreadsheets do not run it as a formula
    ✓ neutralises "+1" so spreadsheets do not run it as a formula
    ✓ neutralises "-1" so spreadsheets do not run it as a formula
    ✓ neutralises "@cmd" so spreadsheets do not run it as a formula (1 ms)
    ✓ neutralises "\tx" so spreadsheets do not run it as a formula
    ✓ neutralises "\rx" so spreadsheets do not run it as a formula
    ✓ leaves ordinary negative numbers alone when they are numbers, not text
PASS tests/unit/env.test.ts
  env
    ✓ refuses to start without a JWT secret (5 ms)
    ✓ refuses a JWT secret shorter than 32 characters
    ✓ parses a comma-separated list of CORS origins (1 ms)
    ✓ defaults the port to 4000
    ✓ parses PROTECTED_ACCOUNTS as a lower-cased email list, empty by default
PASS tests/unit/requireRole.test.ts
  requireRole
    ✓ lets an admin through
    ✓ forbids a regular user (1 ms)
    ✓ rejects an unauthenticated request
```
