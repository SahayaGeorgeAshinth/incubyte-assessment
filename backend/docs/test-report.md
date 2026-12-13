# Backend test report

Generated 2026-12-13T10:45Z with `npm run test:coverage` against PostgreSQL 16.

```
Statements   : 98.3% ( 929/945 )
Branches     : 90.34% ( 290/321 )
Functions    : 99.13% ( 230/232 )
Lines        : 98.69% ( 830/841 )
Test Suites: 25 passed, 25 total
Tests:       319 passed, 319 total
```

## Test cases

```
PASS tests/integration/waitlist.test.ts
  ✓ booking a ticket takes you off that event’s waitlist (52 ms)
  ✓ shows admins how many people are waiting for each event (71 ms)
  ✓ stops counting a waitlist once its event has started (54 ms)
  POST /api/events/:id/waitlist
    ✓ puts people on a sold-out event’s waitlist in the order they joined (372 ms)
    ✓ is safe to repeat: joining again keeps your place (91 ms)
    ✓ sends people to book instead while seats are left (50 ms)
    ✓ refuses cancelled, started and unknown events (67 ms)
    ✓ refuses someone who already holds the most tickets allowed (45 ms)
    ✓ needs a signed-in user (44 ms)
  DELETE /api/events/:id/waitlist
    ✓ takes you off the list and moves the people behind you up (69 ms)
  GET /api/waitlist/me
    ✓ lists your waitlist places with the event and your position (63 ms)
    ✓ leaves events that have already started off your list (56 ms)
  when seats free up
    ✓ tells everyone waiting when a guest cancels, and clears the list (73 ms)
    ✓ tells everyone waiting when an admin adds seats (57 ms)
    ✓ tells everyone waiting when an admin raises the seat count by editing the event (54 ms)
    ✓ keeps people waiting when an edit leaves the event sold out (51 ms)
    ✓ tells waiting people when the event is cancelled instead (54 ms)
    ✓ still cancels the booking when a notice cannot be delivered (75 ms)
PASS tests/integration/promo-codes.test.ts
  admin promo codes
    ✓ creates a code in capitals and lists it with its usage (165 ms)
    ✓ refuses a code that already exists, whatever its case (112 ms)
    ✓ validates {"code":"AB","percentOff":10} (33 ms)
    ✓ validates {"code":"NO SPACES","percentOff":10} (37 ms)
    ✓ validates {"code":"ZERO","percentOff":0} (29 ms)
    ✓ validates {"code":"TOOMUCH","percentOff":101} (36 ms)
    ✓ validates {"code":"HALF","percentOff":12.5} (31 ms)
    ✓ validates {"code":"NONE","percentOff":10,"maxUses":0} (31 ms)
    ✓ validates {"code":"OLD","percentOff":10,"expiresAt":"2026-12-12T10:44:48.609Z"} (37 ms)
    ✓ refuses a code for an unknown event (31 ms)
    ✓ switches a code off, after which it no longer works (48 ms)
    ✓ is for admins only (31 ms)
  using a promo code
    ✓ previews the discount before booking, rounded to the paisa (44 ms)
    ✓ does not preview a discount for an event that cannot be booked (44 ms)
    ✓ charges the discounted total, records the code and counts a use (48 ms)
    ✓ books at full price without a code, and shows no discount (36 ms)
    ✓ can make tickets free (44 ms)
    ✓ refuses a bad code and leaves the seats unsold (106 ms)
    ✓ gives the last use of a code to exactly one of two people booking at once (60 ms)
    ✓ replays a retried booking with the same code, and refuses the key for a different code (58 ms)
    ✓ counts discounted totals as revenue on the sales dashboard (63 ms)
PASS tests/integration/cancel-event.test.ts
  POST /api/events/:id/cancel
    ✓ cancels the event and every confirmed booking, and returns the seats (192 ms)
    ✓ tells each affected guest once, with the reason (48 ms)
    ✓ works without a reason, and treats a blank reason as none (38 ms)
    ✓ keeps the reason on one line, so it reads cleanly in notices and logs (37 ms)
    ✓ rejects a reason over 500 characters (35 ms)
    ✓ refuses to cancel twice, an event that has started, or an unknown event (53 ms)
    ✓ is for admins only (33 ms)
  a cancelled event
    ✓ drops out of the listing and search, but can still be opened (57 ms)
    ✓ cannot be booked (48 ms)
    ✓ cannot be edited, given more seats or checked in, but can be deleted (63 ms)
    ✓ shows on the guest's bookings with the organiser's reason (47 ms)
    ✓ is not counted as upcoming on the sales dashboard (58 ms)
  cancelling while people are booking
    ✓ never leaves a confirmed booking on a cancelled event (122 ms)
PASS tests/integration/events.test.ts
  access control
    ✓ requires a token to list events (149 ms)
    ✓ forbids regular users from creating events (26 ms)
    ✓ forbids regular users from updating, deleting or adding seats (37 ms)
  role changes
    ✓ takes effect immediately: a demoted admin loses access even with an old token (26 ms)
  POST /api/events
    ✓ creates an event and returns it with numeric price and normalised code and category (27 ms)
    ✓ rejects a duplicate event code with a clear 409 (103 ms)
    ✓ treats event codes as case-insensitive when checking uniqueness (31 ms)
    ✓ rejects missing code with 400 (27 ms)
    ✓ rejects code with spaces inside with 400 (32 ms)
    ✓ rejects code too short with 400 (30 ms)
    ✓ rejects code too long with 400 (28 ms)
    ✓ rejects missing name with 400 (26 ms)
    ✓ rejects blank venue with 400 (26 ms)
    ✓ rejects unknown category with 400 (27 ms)
    ✓ rejects invalid date with 400 (26 ms)
    ✓ rejects date in the past with 400 (26 ms)
    ✓ rejects negative price with 400 (26 ms)
    ✓ rejects price with more than 2 decimals with 400 (24 ms)
    ✓ rejects price as a string with 400 (25 ms)
    ✓ rejects fractional seats with 400 (29 ms)
    ✓ rejects negative seats with 400 (26 ms)
    ✓ allows a free event (price 0) and an event with 0 seats (25 ms)
  GET /api/events
    ✓ lists only upcoming events, soonest first (28 ms)
    ✓ returns an empty list when there are no upcoming events (25 ms)
  GET /api/events/:id
    ✓ returns a single event (30 ms)
    ✓ returns 404 for unknown id 00000000-0000-0000-0000-000000000000 (27 ms)
    ✓ returns 404 for unknown id not-a-uuid (28 ms)
  PUT /api/events/:id
    ✓ updates only the provided fields (32 ms)
    ✓ allows keeping the event's own code (33 ms)
    ✓ rejects changing the code to one another event uses (39 ms)
    ✓ rejects an empty update (29 ms)
    ✓ rejects moving an event into the past (28 ms)
    ✓ returns 404 for an unknown event (29 ms)
  DELETE /api/events/:id
    ✓ deletes the event (33 ms)
    ✓ returns 404 for an unknown event (28 ms)
  POST /api/events/:id/add-seats
    ✓ increases seats available by the given amount (30 ms)
    ✓ rejects zero seats with 400 and leaves seats unchanged (28 ms)
    ✓ rejects negative seats with 400 and leaves seats unchanged (32 ms)
    ✓ rejects fractional seats with 400 and leaves seats unchanged (27 ms)
    ✓ rejects a string seats with 400 and leaves seats unchanged (26 ms)
    ✓ rejects too large seats with 400 and leaves seats unchanged (28 ms)
    ✓ rejects missing seats with 400 and leaves seats unchanged (31 ms)
    ✓ refuses to push an event past 1,000,000 seats with 409 and leaves seats unchanged (30 ms)
    ✓ allows reaching exactly 1,000,000 seats (42 ms)
    ✓ refuses to add seats to an event that has already started (30 ms)
    ✓ returns 404 for an unknown event (25 ms)
  GET /api/events/search
    ✓ matches name case-insensitively and partially, upcoming only (32 ms)
    ✓ filters by venue (33 ms)
    ✓ filters by category case-insensitively (29 ms)
    ✓ filters by an inclusive date range (31 ms)
    ✓ treats a date-only "to" as the end of that day (31 ms)
    ✓ filters by an inclusive price range (30 ms)
    ✓ combines filters (30 ms)
    ✓ includes past events when includePast=true (30 ms)
    ✓ returns all upcoming events when no filters are given (29 ms)
    ✓ returns an empty list when nothing matches (29 ms)
    ✓ ignores empty filter values, as sent by an untouched search form (30 ms)
    ✓ treats SQL wildcard characters in text filters literally (34 ms)
    ✓ rejects from after to with 400 (28 ms)
    ✓ rejects minPrice above maxPrice with 400 (29 ms)
    ✓ rejects an invalid date with 400 (29 ms)
    ✓ rejects a non-numeric price with 400 (32 ms)
    ✓ rejects a negative price with 400 (29 ms)
    ✓ rejects an unknown category with 400 (44 ms)
PASS tests/integration/check-in.test.ts
  POST /api/admin/events/:id/check-in
    ✓ checks in a ticket from its QR code and reports the door count (189 ms)
    ✓ accepts the bare booking id, any letter case and surrounding spaces (40 ms)
    ✓ accepts the 8-character reference printed on the ticket (37 ms)
    ✓ asks for the full code when a short reference matches more than one booking (35 ms)
    ✓ reports a second scan of the same ticket without checking it in again (44 ms)
    ✓ lets exactly one of several simultaneous scans check the ticket in (67 ms)
    ✓ refuses a cancelled booking (38 ms)
    ✓ refuses a ticket for a different event and names that event (32 ms)
    ✓ does not find a reference that belongs to another event (32 ms)
    ✓ returns 404 for a well-formed code that matches no booking (30 ms)
    ✓ rejects an empty code with 400 (27 ms)
    ✓ rejects a missing code with 400 (29 ms)
    ✓ rejects a code that is not text with 400 (29 ms)
    ✓ rejects a QR code from somewhere else with 400 (28 ms)
    ✓ rejects a reference that is too short with 400 (27 ms)
    ✓ rejects an absurdly long code with 400 (28 ms)
    ✓ closes check-in a day after the event starts (28 ms)
    ✓ still allows check-in after the doors open and the event has started (33 ms)
    ✓ returns 404 for an unknown event (29 ms)
    ✓ is for admins only (34 ms)
  DELETE /api/admin/events/:id/check-in/:bookingId
    ✓ undoes a check-in made by mistake (53 ms)
    ✓ is harmless for a ticket that was never checked in (33 ms)
    ✓ returns 404 for a booking of another event or no booking at all (39 ms)
    ✓ returns 404 for an unknown event (26 ms)
    ✓ counts nothing for an event whose only booking was cancelled (33 ms)
    ✓ is for admins only (30 ms)
  check-in and the rest of the app
    ✓ stops a checked-in booking from being cancelled, so its seats are not resold (41 ms)
    ✓ lets a cancel and a scan that arrive together never both succeed (143 ms)
    ✓ shows the check-in time on the guest’s own booking (40 ms)
    ✓ marks who has arrived on the attendee list and in its CSV (49 ms)
PASS tests/integration/bookings.test.ts
  POST /api/events/:id/book
    ✓ creates a confirmed booking, priced at the current ticket price, and decrements seats (178 ms)
    ✓ allows booking every remaining seat (46 ms)
    ✓ rejects more tickets than seats available with 409 and leaves seats unchanged (35 ms)
    ✓ rejects booking a sold-out event (35 ms)
    ✓ rejects zero tickets with 400 and leaves seats unchanged (36 ms)
    ✓ rejects negative tickets with 400 and leaves seats unchanged (36 ms)
    ✓ rejects fractional tickets with 400 and leaves seats unchanged (33 ms)
    ✓ rejects a numeric string tickets with 400 and leaves seats unchanged (34 ms)
    ✓ rejects null tickets with 400 and leaves seats unchanged (38 ms)
    ✓ rejects missing tickets with 400 and leaves seats unchanged (42 ms)
    ✓ rejects above the per-booking limit of 10 tickets with 400 and leaves seats unchanged (36 ms)
    ✓ rejects booking an event that has already started (36 ms)
    ✓ returns 404 for an unknown event (35 ms)
    ✓ requires authentication (29 ms)
    ✓ never oversells under concurrent requests (124 ms)
  GET /api/bookings/me
    ✓ returns only the caller's bookings, newest first, with event details (73 ms)
    ✓ keeps the price paid even if the ticket price changes later (53 ms)
    ✓ returns an empty list for a user with no bookings (33 ms)
    ✓ requires authentication (32 ms)
  POST /api/bookings/:id/cancel
    ✓ cancels the booking and returns its tickets to the event (56 ms)
    ✓ forbids cancelling someone else's booking, even for an admin (55 ms)
    ✓ rejects cancelling the same booking twice without returning seats twice (58 ms)
    ✓ returns seats only once when the same cancel is sent concurrently (65 ms)
    ✓ rejects cancelling once the event has started (43 ms)
    ✓ returns 404 for unknown booking 00000000-0000-0000-0000-000000000000 (37 ms)
    ✓ returns 404 for unknown booking nope (32 ms)
  deleting events that have bookings
    ✓ refuses to delete an upcoming event with confirmed bookings (42 ms)
    ✓ deletes an event whose bookings are all cancelled, together with those bookings (63 ms)
PASS tests/integration/docs.test.ts
  API documentation
    ✓ serves a valid OpenAPI 3 document at /api/openapi.json (146 ms)
    ✓ documents every public endpoint of the API (5 ms)
    ✓ serves interactive Swagger UI at /api/docs without needing a token (3 ms)
PASS tests/integration/concurrency.test.ts
  seat inventory under concurrent load
    ✓ never oversells when many users request different ticket counts at once (279 ms)
    ✓ sells out exactly when demand exceeds supply by single tickets (201 ms)
    ✓ keeps the invariant when bookings and cancellations interleave (122 ms)
    ✓ keeps the invariant when an admin adds seats during a booking rush (150 ms)
    ✓ lets only one of many concurrent cancels of the same booking return seats (86 ms)
PASS tests/integration/idempotency.test.ts
  Idempotent booking (Idempotency-Key header)
    ✓ replays the original booking when the same key is sent again, without taking more seats (192 ms)
    ✓ treats different keys as different bookings (48 ms)
    ✓ scopes keys to the user, so two people can use the same key independently (44 ms)
    ✓ rejects reusing a key for a different request with 422 and changes nothing (45 ms)
    ✓ books exactly once when many identical requests race (178 ms)
    ✓ does not remember a key when the booking failed, so the same key can succeed later (51 ms)
    ✓ replays the booking in its current state, even after it was cancelled (50 ms)
    ✓ rejects a key that is empty with 400 (26 ms)
    ✓ rejects a key that is too long with 400 (28 ms)
    ✓ rejects a key that is full of unsafe characters with 400 (24 ms)
    ✓ still books normally without a key (41 ms)
PASS tests/integration/auth.test.ts
  POST /api/auth/register
    ✓ creates a USER account and returns a token without exposing the password hash (141 ms)
    ✓ stores a bcrypt hash, never the plain password (22 ms)
    ✓ normalises the email to lower case and trims whitespace (18 ms)
    ✓ rejects a duplicate email regardless of case with 409 (94 ms)
    ✓ ignores a client-supplied role so nobody can self-register as ADMIN (17 ms)
    ✓ rejects missing name with 400 and points at the field (13 ms)
    ✓ rejects blank name with 400 and points at the field (13 ms)
    ✓ rejects name over 100 chars with 400 and points at the field (13 ms)
    ✓ rejects missing email with 400 and points at the field (13 ms)
    ✓ rejects invalid email with 400 and points at the field (13 ms)
    ✓ rejects missing password with 400 and points at the field (12 ms)
    ✓ rejects short password with 400 and points at the field (13 ms)
    ✓ rejects password without a digit with 400 and points at the field (12 ms)
    ✓ rejects password without a letter with 400 and points at the field (13 ms)
    ✓ rejects password over 72 chars with 400 and points at the field (14 ms)
    ✓ rejects non-string password with 400 and points at the field (13 ms)
  POST /api/auth/login
    ✓ returns a token and the user for valid credentials (22 ms)
    ✓ accepts the email in any case (20 ms)
    ✓ rejects a wrong password with a generic 401 (18 ms)
    ✓ rejects an unknown email with the same generic 401 (no account enumeration) (25 ms)
    ✓ rejects a missing password with 400 (16 ms)
  GET /api/auth/me (authentication middleware)
    ✓ returns the current user for a valid token (17 ms)
    ✓ rejects a request without a token (12 ms)
    ✓ rejects a non-bearer scheme (11 ms)
    ✓ rejects an empty bearer token (11 ms)
    ✓ rejects a garbage token (11 ms)
    ✓ rejects a token signed with a different secret (17 ms)
    ✓ rejects an expired token (18 ms)
    ✓ rejects an unsigned (alg "none") token (17 ms)
    ✓ rejects a valid token whose user no longer exists (20 ms)
PASS tests/integration/password-reset.test.ts
  POST /api/auth/forgot-password
    ✓ sends a single-use reset link for a known email and answers generically (158 ms)
    ✓ gives the same answer for an unknown email and sends nothing, so accounts cannot be discovered (24 ms)
    ✓ stores only a hash of the token, never the token itself (23 ms)
    ✓ rejects an invalid email with 400 (25 ms)
  POST /api/auth/reset-password
    ✓ sets the new password, so the old one stops working (40 ms)
    ✓ signs out every existing session of the account (35 ms)
    ✓ works only once (44 ms)
    ✓ lets exactly one of several simultaneous uses of the same link succeed (47 ms)
    ✓ rejects an expired link (32 ms)
    ✓ invalidates older links when a new one is requested (45 ms)
    ✓ rejects a made-up token (30 ms)
    ✓ applies the same password rules as registration and keeps the link usable (33 ms)
    ✓ cannot be used to take over a different account (45 ms)
  reset link delivery
    ✓ still answers 202 when delivery fails, and logs the failure without the link (28 ms)
    ✓ the default notifier writes the link to the server log (20 ms)
PASS tests/integration/ticket-limit.test.ts
  Per-person ticket limit for one event
    ✓ is 10 tickets (149 ms)
    ✓ allows several bookings up to the limit in total (49 ms)
    ✓ rejects a booking that would take the person past the limit, and keeps the seats (47 ms)
    ✓ does not count cancelled bookings (32 ms)
    ✓ counts each event and each person separately (49 ms)
    ✓ holds under parallel requests from the same person (73 ms)
PASS tests/integration/change-password.test.ts
  POST /api/auth/change-password
    ✓ changes the password and returns a fresh token for the current session (164 ms)
    ✓ signs out other sessions that used the old password (34 ms)
    ✓ rejects a wrong current password with 400 and changes nothing (28 ms)
    ✓ rejects a new password equal to the current one (21 ms)
    ✓ applies the registration password rules to the new password (20 ms)
    ✓ requires a signed-in user (19 ms)
  POST /api/auth/change-password for protected demo accounts
    ✓ refuses with 403 for an account listed in PROTECTED_ACCOUNTS and keeps the old password (25 ms)
    ✓ still lets accounts that are not listed change their password (24 ms)
PASS tests/integration/stats.test.ts
  GET /api/admin/stats
    ✓ requires authentication (165 ms)
    ✓ is forbidden for regular users (27 ms)
    ✓ returns zeroed totals and no events when nothing exists (42 ms)
    ✓ reports seats sold, revenue and occupancy per event from confirmed bookings only (35 ms)
    ✓ aggregates totals across all events and counts only future ones as upcoming (34 ms)
    ✓ reports zero occupancy for an event with no capacity instead of dividing by zero (31 ms)
    ✓ orders events by date, soonest first (32 ms)
PASS tests/integration/attendees.test.ts
  GET /api/admin/events/:id/attendees
    ✓ lists confirmed bookings in booking order with the ticket total (165 ms)
    ✓ returns an empty list for an event nobody has booked (40 ms)
    ✓ exports a CSV that is safe to open in a spreadsheet (40 ms)
    ✓ rejects an unknown format with 400 (34 ms)
    ✓ returns 404 for an unknown event (34 ms)
    ✓ is for admins only (32 ms)
PASS tests/integration/calendar.test.ts
  GET /api/bookings/:id/calendar.ics
    ✓ downloads the booking as an iCalendar file named after the event code (248 ms)
    ✓ hides other people's bookings with 403 (31 ms)
    ✓ returns 404 for an unknown booking and 401 without a token (32 ms)
PASS tests/integration/security.test.ts
  security headers
    ✓ sets hardened HTTP headers on every response (10 ms)
  rate limiting
    ✓ throttles repeated auth attempts with a JSON 429 and standard RateLimit headers (90 ms)
    ✓ applies the auth limit to /api/auth/forgot-password, so reset links and current passwords cannot be brute forced (8 ms)
    ✓ applies the auth limit to /api/auth/reset-password, so reset links and current passwords cannot be brute forced (7 ms)
    ✓ applies the auth limit to /api/auth/change-password, so reset links and current passwords cannot be brute forced (6 ms)
    ✓ keeps the auth limit separate from the rest of the API (10 ms)
    ✓ applies a general limit to all API routes (6 ms)
    ✓ does not share counters between separately created apps (21 ms)
PASS tests/integration/app.test.ts
  app basics
    ✓ GET /api/health reports the service is up (4 ms)
    ✓ returns a JSON 404 for unknown routes (1 ms)
    ✓ returns 400 with a clear error for malformed JSON bodies (4 ms)
    ✓ allows the configured frontend origin via CORS (1 ms)
    GET /api/version
      ✓ reports the deployed commit so a deploy can be confirmed (6 ms)
      ✓ reports a null commit when the host does not provide one (3 ms)
      ✓ needs no sign-in (2 ms)
PASS tests/integration/static.test.ts
  serving the built website (single-service deploys)
    ✓ serves index.html at the root (8 ms)
    ✓ serves static assets with long-lived caching (2 ms)
    ✓ falls back to index.html for client-side routes (3 ms)
    ✓ keeps JSON 404s for unknown API routes (2 ms)
    ✓ still answers API requests (2 ms)
    ✓ returns 404 for a missing asset instead of the HTML shell (2 ms)
  without a static directory
    ✓ does not serve anything outside /api (4 ms)
PASS tests/unit/errorHandler.test.ts
  errorHandler
    ✓ maps HttpErrors to their status and message (3 ms)
    ✓ hides unexpected errors behind a generic 500 (2 ms)
    ✓ rejects oversized bodies with 413 (2 ms)
PASS tests/unit/auth.service.test.ts
  AuthService.login
    ✓ still runs a password comparison for unknown emails, so response time does not reveal which emails exist (6 ms)
PASS tests/unit/calendar.test.ts
  escapeIcsText
    ✓ escapes backslashes, semicolons, commas and newlines as RFC 5545 requires (1 ms)
  foldIcsLine
    ✓ leaves lines of 75 characters or fewer alone
    ✓ folds longer lines with CRLF and a leading space (1 ms)
    ✓ never splits a multi-byte character
  bookingToIcs
    ✓ builds a VCALENDAR with one event at the booked time and place (1 ms)
    ✓ marks a cancelled booking as cancelled (1 ms)
    ✓ escapes user-entered text so it cannot inject calendar properties (1 ms)
    ✓ says "1 ticket" in the singular
PASS tests/unit/requireRole.test.ts
  requireRole
    ✓ lets an admin through (1 ms)
    ✓ forbids a regular user (1 ms)
    ✓ rejects an unauthenticated request
PASS tests/unit/env.test.ts
  env
    ✓ refuses to start without a JWT secret (6 ms)
    ✓ refuses a JWT secret shorter than 32 characters
    ✓ parses a comma-separated list of CORS origins
    ✓ defaults the port to 4000
    ✓ parses PROTECTED_ACCOUNTS as a lower-cased email list, empty by default
PASS tests/unit/csv.test.ts
  toCsv
    ✓ writes a header row and one CRLF-terminated row per record
    ✓ quotes fields containing commas, quotes or line breaks, doubling inner quotes (1 ms)
    ✓ neutralises "=SUM(A1)" so spreadsheets do not run it as a formula
    ✓ neutralises "+1" so spreadsheets do not run it as a formula
    ✓ neutralises "-1" so spreadsheets do not run it as a formula
    ✓ neutralises "@cmd" so spreadsheets do not run it as a formula
    ✓ neutralises "\tx" so spreadsheets do not run it as a formula (1 ms)
    ✓ neutralises "\rx" so spreadsheets do not run it as a formula
    ✓ leaves ordinary negative numbers alone when they are numbers, not text
```
