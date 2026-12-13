# Backend test report

Generated 2026-12-13T13:28Z with `npm run test:coverage` against PostgreSQL 16.

```
Statements   : 97.99% ( 1027/1048 )
Branches     : 90.5% ( 324/358 )
Functions    : 98.44% ( 253/257 )
Lines        : 98.6% ( 919/932 )
Test Suites: 29 passed, 29 total
Tests:       356 passed, 356 total
```

## Test cases

```
PASS tests/integration/events.test.ts
  access control
    ✓ requires a token to list events
    ✓ forbids regular users from creating events
    ✓ forbids regular users from updating, deleting or adding seats
  role changes
    ✓ takes effect immediately: a demoted admin loses access even with an old token
  POST /api/events
    ✓ creates an event and returns it with numeric price and normalised code and category
    ✓ rejects a duplicate event code with a clear 409
    ✓ treats event codes as case-insensitive when checking uniqueness
    ✓ rejects missing code with 400
    ✓ rejects code with spaces inside with 400
    ✓ rejects code too short with 400
    ✓ rejects code too long with 400
    ✓ rejects missing name with 400
    ✓ rejects blank venue with 400
    ✓ rejects unknown category with 400
    ✓ rejects invalid date with 400
    ✓ rejects date in the past with 400
    ✓ rejects negative price with 400
    ✓ rejects price with more than 2 decimals with 400
    ✓ rejects price as a string with 400
    ✓ rejects fractional seats with 400
    ✓ rejects negative seats with 400
    ✓ allows a free event (price 0) and an event with 0 seats
  GET /api/events
    ✓ lists only upcoming events, soonest first
    ✓ returns an empty list when there are no upcoming events
  GET /api/events/:id
    ✓ returns a single event
    ✓ returns 404 for unknown id 00000000-0000-0000-0000-000000000000
    ✓ returns 404 for unknown id not-a-uuid
  PUT /api/events/:id
    ✓ updates only the provided fields
    ✓ allows keeping the event's own code
    ✓ rejects changing the code to one another event uses
    ✓ rejects an empty update
    ✓ rejects moving an event into the past
    ✓ refuses to change its seats once the event has started, and changes nothing
    ✓ refuses to change its price once the event has started, and changes nothing
    ✓ refuses to change its date, moving it back into the future once the event has started, and changes nothing
    ✓ returns 404 for an unknown event
  DELETE /api/events/:id
    ✓ deletes the event
    ✓ returns 404 for an unknown event
  POST /api/events/:id/add-seats
    ✓ increases seats available by the given amount
    ✓ rejects zero seats with 400 and leaves seats unchanged
    ✓ rejects negative seats with 400 and leaves seats unchanged
    ✓ rejects fractional seats with 400 and leaves seats unchanged
    ✓ rejects a string seats with 400 and leaves seats unchanged
    ✓ rejects too large seats with 400 and leaves seats unchanged
    ✓ rejects missing seats with 400 and leaves seats unchanged
    ✓ refuses to push an event past 1,000,000 seats with 409 and leaves seats unchanged
    ✓ allows reaching exactly 1,000,000 seats
    ✓ refuses to add seats to an event that has already started
    ✓ returns 404 for an unknown event
  GET /api/events/search
    ✓ matches name case-insensitively and partially, upcoming only
    ✓ filters by venue
    ✓ filters by category case-insensitively
    ✓ filters by an inclusive date range
    ✓ treats a date-only "to" as the end of that day
    ✓ filters by an inclusive price range
    ✓ combines filters
    ✓ includes past events when includePast=true
    ✓ returns all upcoming events when no filters are given
    ✓ returns an empty list when nothing matches
    ✓ ignores empty filter values, as sent by an untouched search form
    ✓ treats SQL wildcard characters in text filters literally
    ✓ rejects from after to with 400
    ✓ rejects minPrice above maxPrice with 400
    ✓ rejects an invalid date with 400
    ✓ rejects a non-numeric price with 400
    ✓ rejects a negative price with 400
    ✓ rejects an unknown category with 400
PASS tests/integration/check-in.test.ts
  POST /api/admin/events/:id/check-in
    ✓ checks in a ticket from its QR code and reports the door count
    ✓ accepts the bare booking id, any letter case and surrounding spaces
    ✓ accepts the ticket link that the QR code holds, from any TicketHive address
    ✓ refuses a link that is not a TicketHive ticket link
    ✓ accepts the 8-character reference printed on the ticket
    ✓ asks for the full code when a short reference matches more than one booking
    ✓ reports a second scan of the same ticket without checking it in again
    ✓ lets exactly one of several simultaneous scans check the ticket in
    ✓ refuses a cancelled booking
    ✓ refuses a ticket for a different event and names that event
    ✓ does not find a reference that belongs to another event
    ✓ returns 404 for a well-formed code that matches no booking
    ✓ rejects an empty code with 400
    ✓ rejects a missing code with 400
    ✓ rejects a code that is not text with 400
    ✓ rejects a QR code from somewhere else with 400
    ✓ rejects a reference that is too short with 400
    ✓ rejects an absurdly long code with 400
    ✓ closes check-in a day after the event starts
    ✓ still allows check-in after the doors open and the event has started
    ✓ returns 404 for an unknown event
    ✓ is for admins only
  GET /api/admin/tickets/:bookingId
    ✓ shows door staff whose ticket it is and which event it is for, without checking it in
    ✓ shows a cancelled booking and an earlier check-in as they are
    ✓ returns 404 when no booking matches, including for text that is not a booking id
    ✓ is for admins only
  DELETE /api/admin/events/:id/check-in/:bookingId
    ✓ undoes a check-in made by mistake
    ✓ is harmless for a ticket that was never checked in
    ✓ returns 404 for a booking of another event or no booking at all
    ✓ returns 404 for an unknown event
    ✓ counts nothing for an event whose only booking was cancelled
    ✓ is for admins only
  check-in and the rest of the app
    ✓ stops a checked-in booking from being cancelled, so its seats are not resold
    ✓ lets a cancel and a scan that arrive together never both succeed
    ✓ shows the check-in time on the guest’s own booking
    ✓ marks who has arrived on the attendee list and in its CSV
PASS tests/integration/bookings.test.ts
  POST /api/events/:id/book
    ✓ creates a confirmed booking, priced at the current ticket price, and decrements seats
    ✓ allows booking every remaining seat
    ✓ rejects more tickets than seats available with 409 and leaves seats unchanged
    ✓ rejects booking a sold-out event
    ✓ rejects zero tickets with 400 and leaves seats unchanged
    ✓ rejects negative tickets with 400 and leaves seats unchanged
    ✓ rejects fractional tickets with 400 and leaves seats unchanged
    ✓ rejects a numeric string tickets with 400 and leaves seats unchanged
    ✓ rejects null tickets with 400 and leaves seats unchanged
    ✓ rejects missing tickets with 400 and leaves seats unchanged
    ✓ rejects above the per-booking limit of 10 tickets with 400 and leaves seats unchanged
    ✓ rejects booking an event that has already started
    ✓ returns 404 for an unknown event
    ✓ requires authentication
    ✓ never oversells under concurrent requests
  GET /api/bookings/me
    ✓ returns only the caller's bookings, newest first, with event details
    ✓ keeps the price paid even if the ticket price changes later
    ✓ returns an empty list for a user with no bookings
    ✓ requires authentication
  POST /api/bookings/:id/cancel
    ✓ cancels the booking and returns its tickets to the event
    ✓ forbids cancelling someone else's booking, even for an admin
    ✓ rejects cancelling the same booking twice without returning seats twice
    ✓ returns seats only once when the same cancel is sent concurrently
    ✓ rejects cancelling once the event has started
    ✓ returns 404 for unknown booking 00000000-0000-0000-0000-000000000000
    ✓ returns 404 for unknown booking nope
  deleting events that have bookings
    ✓ refuses to delete an upcoming event with confirmed bookings
    ✓ deletes an event whose bookings are all cancelled, together with those bookings
PASS tests/integration/promo-codes.test.ts
  admin promo codes
    ✓ creates a code in capitals and lists it with its usage
    ✓ refuses a code that already exists, whatever its case
    ✓ validates {"code":"AB","percentOff":10}
    ✓ validates {"code":"NO SPACES","percentOff":10}
    ✓ validates {"code":"ZERO","percentOff":0}
    ✓ validates {"code":"TOOMUCH","percentOff":101}
    ✓ validates {"code":"HALF","percentOff":12.5}
    ✓ validates {"code":"NONE","percentOff":10,"maxUses":0}
    ✓ validates {"code":"OLD","percentOff":10,"expiresAt":"2026-12-12T13:28:03.404Z"}
    ✓ refuses a code for an unknown event
    ✓ switches a code off, after which it no longer works
    ✓ is for admins only
  using a promo code
    ✓ previews the discount before booking, rounded to the paisa
    ✓ does not preview a discount for an event that cannot be booked
    ✓ charges the discounted total, records the code and counts a use
    ✓ books at full price without a code, and shows no discount
    ✓ can make tickets free
    ✓ refuses a bad code and leaves the seats unsold
    ✓ gives the last use of a code to exactly one of two people booking at once
    ✓ replays a retried booking with the same code, and refuses the key for a different code
    ✓ counts discounted totals as revenue on the sales dashboard
PASS tests/integration/waitlist.test.ts
  ✓ booking a ticket takes you off that event’s waitlist
  ✓ shows admins how many people are waiting for each event
  ✓ stops counting a waitlist once its event has started
  POST /api/events/:id/waitlist
    ✓ puts people on a sold-out event’s waitlist in the order they joined
    ✓ is safe to repeat: joining again keeps your place
    ✓ sends people to book instead while seats are left
    ✓ refuses cancelled, started and unknown events
    ✓ refuses someone who already holds the most tickets allowed
    ✓ needs a signed-in user
  DELETE /api/events/:id/waitlist
    ✓ takes you off the list and moves the people behind you up
  GET /api/waitlist/me
    ✓ lists your waitlist places with the event and your position
    ✓ leaves events that have already started off your list
  when seats free up
    ✓ tells everyone waiting when a guest cancels, and clears the list
    ✓ tells everyone waiting when an admin adds seats
    ✓ tells everyone waiting when an admin raises the seat count by editing the event
    ✓ keeps people waiting when an edit leaves the event sold out
    ✓ tells waiting people when the event is cancelled instead
    ✓ still cancels the booking when a notice cannot be delivered
PASS tests/integration/password-reset.test.ts
  POST /api/auth/forgot-password
    ✓ says plainly that no email will arrive when email is not switched on
    ✓ sends a single-use reset link for a known email and answers generically
    ✓ gives the same answer for an unknown email and sends nothing, so accounts cannot be discovered
    ✓ stores only a hash of the token, never the token itself
    ✓ rejects an invalid email with 400
  POST /api/auth/reset-password
    ✓ sets the new password, so the old one stops working
    ✓ signs out every existing session of the account
    ✓ works only once
    ✓ lets exactly one of several simultaneous uses of the same link succeed
    ✓ rejects an expired link
    ✓ invalidates older links when a new one is requested
    ✓ rejects a made-up token
    ✓ applies the same password rules as registration and keeps the link usable
    ✓ cannot be used to take over a different account
  reset link delivery
    ✓ still answers 202 when delivery fails, and logs the failure without the link
    ✓ the default notifier writes the link to the server log
PASS tests/integration/auth.test.ts
  POST /api/auth/register
    ✓ creates a USER account and returns a token without exposing the password hash
    ✓ stores a bcrypt hash, never the plain password
    ✓ normalises the email to lower case and trims whitespace
    ✓ rejects a duplicate email regardless of case with 409
    ✓ ignores a client-supplied role so nobody can self-register as ADMIN
    ✓ rejects missing name with 400 and points at the field
    ✓ rejects blank name with 400 and points at the field
    ✓ rejects name over 100 chars with 400 and points at the field
    ✓ rejects missing email with 400 and points at the field
    ✓ rejects invalid email with 400 and points at the field
    ✓ rejects missing password with 400 and points at the field
    ✓ rejects short password with 400 and points at the field
    ✓ rejects password without a digit with 400 and points at the field
    ✓ rejects password without a letter with 400 and points at the field
    ✓ rejects password over 72 chars with 400 and points at the field
    ✓ rejects non-string password with 400 and points at the field
  POST /api/auth/login
    ✓ returns a token and the user for valid credentials
    ✓ accepts the email in any case
    ✓ rejects a wrong password with a generic 401
    ✓ rejects an unknown email with the same generic 401 (no account enumeration)
    ✓ rejects a missing password with 400
  GET /api/auth/me (authentication middleware)
    ✓ returns the current user for a valid token
    ✓ rejects a request without a token
    ✓ rejects a non-bearer scheme
    ✓ rejects an empty bearer token
    ✓ rejects a garbage token
    ✓ rejects a token signed with a different secret
    ✓ rejects an expired token
    ✓ rejects an unsigned (alg "none") token
    ✓ rejects a valid token whose user no longer exists
PASS tests/integration/cancel-event.test.ts
  POST /api/events/:id/cancel
    ✓ cancels the event and every confirmed booking, and returns the seats
    ✓ tells each affected guest once, with the reason
    ✓ works without a reason, and treats a blank reason as none
    ✓ keeps the reason on one line, so it reads cleanly in notices and logs
    ✓ rejects a reason over 500 characters
    ✓ refuses to cancel twice, an event that has started, or an unknown event
    ✓ is for admins only
  a cancelled event
    ✓ drops out of the listing and search, but can still be opened
    ✓ cannot be booked
    ✓ cannot be edited, given more seats or checked in, but can be deleted
    ✓ shows on the guest's bookings with the organiser's reason
    ✓ is not counted as upcoming on the sales dashboard
  cancelling while people are booking
    ✓ never leaves a confirmed booking on a cancelled event
PASS tests/integration/idempotency.test.ts
  Idempotent booking (Idempotency-Key header)
    ✓ replays the original booking when the same key is sent again, without taking more seats
    ✓ treats different keys as different bookings
    ✓ scopes keys to the user, so two people can use the same key independently
    ✓ rejects reusing a key for a different request with 422 and changes nothing
    ✓ books exactly once when many identical requests race
    ✓ does not remember a key when the booking failed, so the same key can succeed later
    ✓ replays the booking in its current state, even after it was cancelled
    ✓ rejects a key that is empty with 400
    ✓ rejects a key that is too long with 400
    ✓ rejects a key that is full of unsafe characters with 400
    ✓ still books normally without a key
PASS tests/integration/concurrency.test.ts
  seat inventory under concurrent load
    ✓ never oversells when many users request different ticket counts at once
    ✓ sells out exactly when demand exceeds supply by single tickets
    ✓ keeps the invariant when bookings and cancellations interleave
    ✓ keeps the invariant when an admin adds seats during a booking rush
    ✓ lets only one of many concurrent cancels of the same booking return seats
PASS tests/integration/change-password.test.ts
  POST /api/auth/change-password
    ✓ changes the password and returns a fresh token for the current session
    ✓ signs out other sessions that used the old password
    ✓ rejects a wrong current password with 400 and changes nothing
    ✓ rejects a new password equal to the current one
    ✓ applies the registration password rules to the new password
    ✓ requires a signed-in user
  POST /api/auth/change-password for protected demo accounts
    ✓ refuses with 403 for an account listed in PROTECTED_ACCOUNTS and keeps the old password
    ✓ still lets accounts that are not listed change their password
PASS tests/integration/ticket-limit.test.ts
  Per-person ticket limit for one event
    ✓ is 10 tickets
    ✓ allows several bookings up to the limit in total
    ✓ rejects a booking that would take the person past the limit, and keeps the seats
    ✓ does not count cancelled bookings
    ✓ counts each event and each person separately
    ✓ holds under parallel requests from the same person
PASS tests/integration/attendees.test.ts
  GET /api/admin/events/:id/attendees
    ✓ lists confirmed bookings in booking order with the ticket total
    ✓ returns an empty list for an event nobody has booked
    ✓ exports a CSV that is safe to open in a spreadsheet
    ✓ rejects an unknown format with 400
    ✓ returns 404 for an unknown event
    ✓ is for admins only
PASS tests/integration/stats.test.ts
  GET /api/admin/stats
    ✓ requires authentication
    ✓ is forbidden for regular users
    ✓ returns zeroed totals and no events when nothing exists
    ✓ reports seats sold, revenue and occupancy per event from confirmed bookings only
    ✓ aggregates totals across all events and counts only future ones as upcoming
    ✓ reports zero occupancy for an event with no capacity instead of dividing by zero
    ✓ orders events by date, soonest first
PASS tests/integration/calendar.test.ts
  GET /api/bookings/:id/calendar.ics
    ✓ downloads the booking as an iCalendar file named after the event code
    ✓ hides other people's bookings with 403
    ✓ returns 404 for an unknown booking and 401 without a token
PASS tests/integration/docs.test.ts
  API documentation
    ✓ serves a valid OpenAPI 3 document at /api/openapi.json
    ✓ documents every public endpoint of the API
    ✓ serves interactive Swagger UI at /api/docs without needing a token
PASS tests/integration/security.test.ts
  security headers
    ✓ sets hardened HTTP headers on every response
  rate limiting
    ✓ throttles repeated auth attempts with a JSON 429 and standard RateLimit headers
    ✓ applies the auth limit to /api/auth/forgot-password, so reset links and current passwords cannot be brute forced
    ✓ applies the auth limit to /api/auth/reset-password, so reset links and current passwords cannot be brute forced
    ✓ applies the auth limit to /api/auth/change-password, so reset links and current passwords cannot be brute forced
    ✓ keeps the auth limit separate from the rest of the API
    ✓ applies a general limit to all API routes
    ✓ does not share counters between separately created apps
PASS tests/integration/static.test.ts
  serving the built website (single-service deploys)
    ✓ serves index.html at the root
    ✓ serves static assets with long-lived caching
    ✓ falls back to index.html for client-side routes
    ✓ keeps JSON 404s for unknown API routes
    ✓ still answers API requests
    ✓ returns 404 for a missing asset instead of the HTML shell
  without a static directory
    ✓ does not serve anything outside /api
PASS tests/integration/app.test.ts
  app basics
    ✓ GET /api/health reports the service is up
    ✓ tags every API response with a request ID the browser can read
    ✓ returns a JSON 404 for unknown routes
    ✓ returns 400 with a clear error for malformed JSON bodies
    ✓ allows the configured frontend origin via CORS
    GET /api/version
      ✓ reports the deployed commit so a deploy can be confirmed
      ✓ reports a null commit when the host does not provide one
      ✓ needs no sign-in
PASS tests/unit/requestId.test.ts
  requestId middleware
    ✓ gives every response a fresh request ID when the client sends none
    ✓ makes the ID available to later handlers
    ✓ keeps a safe ID sent by a proxy or client so logs can be joined up
    ✓ replaces an unsafe incoming ID (too long) with a fresh one
    ✓ replaces an unsafe incoming ID (markup) with a fresh one
    ✓ replaces an unsafe incoming ID (spaces) with a fresh one
    ✓ replaces an unsafe incoming ID (empty) with a fresh one
PASS tests/unit/errorHandler.test.ts
  errorHandler
    ✓ maps HttpErrors to their status and message
    ✓ hides unexpected errors behind a generic 500
    ✓ rejects oversized bodies with 413
    with request IDs
      ✓ tells the user the request ID on an unexpected error so support can find it
      ✓ logs the unexpected error once, with the request ID, method and path
      ✓ does not log expected HTTP errors
PASS tests/unit/auth.service.test.ts
  AuthService.login
    ✓ still runs a password comparison for unknown emails, so response time does not reveal which emails exist
PASS tests/unit/requireRole.test.ts
  requireRole
    ✓ lets an admin through
    ✓ forbids a regular user
    ✓ rejects an unauthenticated request
PASS tests/unit/email.test.ts
  BrevoEmailSender
    ✓ sends a plain-text email through Brevo's API with the key in a header
    ✓ fails with the status when Brevo refuses, without repeating the key
  EmailResetNotifier
    ✓ emails the reset link and says it really delivers email
  EmailNotifier
    ✓ emails a notice as it is written
  notifiersFromConfig
    ✓ logs instead of emailing when no email service is configured
    ✓ emails when Brevo is configured
PASS tests/unit/calendar.test.ts
  escapeIcsText
    ✓ escapes backslashes, semicolons, commas and newlines as RFC 5545 requires
  foldIcsLine
    ✓ leaves lines of 75 characters or fewer alone
    ✓ folds longer lines with CRLF and a leading space
    ✓ never splits a multi-byte character
  bookingToIcs
    ✓ builds a VCALENDAR with one event at the booked time and place
    ✓ marks a cancelled booking as cancelled
    ✓ escapes user-entered text so it cannot inject calendar properties
    ✓ says "1 ticket" in the singular
PASS tests/unit/env.test.ts
  env
    ✓ refuses to start without a JWT secret
    ✓ refuses a JWT secret shorter than 32 characters
    ✓ parses a comma-separated list of CORS origins
    ✓ defaults the port to 4000
    ✓ parses PROTECTED_ACCOUNTS as a lower-cased email list, empty by default
    ✓ has no email service unless BREVO_API_KEY and EMAIL_FROM are both set
    ✓ refuses to start with only half of the email settings
PASS tests/unit/csv.test.ts
  toCsv
    ✓ writes a header row and one CRLF-terminated row per record
    ✓ quotes fields containing commas, quotes or line breaks, doubling inner quotes
    ✓ neutralises "=SUM(A1)" so spreadsheets do not run it as a formula
    ✓ neutralises "+1" so spreadsheets do not run it as a formula
    ✓ neutralises "-1" so spreadsheets do not run it as a formula
    ✓ neutralises "@cmd" so spreadsheets do not run it as a formula
    ✓ neutralises "\tx" so spreadsheets do not run it as a formula
    ✓ neutralises "\rx" so spreadsheets do not run it as a formula
    ✓ leaves ordinary negative numbers alone when they are numbers, not text
PASS tests/unit/noticeDate.test.ts
  formatNoticeDate
    ✓ reads like a date a person would write, in UTC
    ✓ uses a 24-hour clock with leading zeros
    ✓ does not depend on the server time zone
PASS tests/unit/shutdown.test.ts
  graceful shutdown
    ✓ stops taking requests, lets open ones finish, then closes the database and exits cleanly
    ✓ ignores a second signal while already shutting down
    ✓ gives up and exits with an error if open requests do not finish in time
    ✓ still closes the database and exits with an error if the server fails to close
    ✓ exits with an error if the database fails to disconnect
 src                        |     100 |      100 |     100 |     100 |                   
  app.ts                    |     100 |      100 |     100 |     100 |                   
 src/config                 |     100 |    85.29 |     100 |     100 |                   
  env.ts                    |     100 |    85.29 |     100 |     100 | 30-35,39,55,77    
 src/docs                   |     100 |      100 |     100 |     100 |                   
  openapi.ts                |     100 |      100 |     100 |     100 |                   
 src/errors                 |     100 |       50 |     100 |     100 |                   
  HttpError.ts              |     100 |       50 |     100 |     100 | 35                
 src/lib                    |   96.77 |    66.66 |     100 |     100 |                   
  prisma.ts                 |     100 |      100 |     100 |     100 |                   
  shutdown.ts               |   96.55 |    66.66 |     100 |     100 | 33                
 src/middleware             |   95.45 |    89.65 |     100 |   96.29 |                   
  auth.ts                   |   96.66 |     90.9 |     100 |     100 | 46                
  errorHandler.ts           |   88.88 |    85.71 |     100 |      88 | 25-28             
  requestId.ts              |     100 |      100 |     100 |     100 |                   
  security.ts               |     100 |      100 |     100 |     100 |                   
  staticSite.ts             |     100 |      100 |     100 |     100 |                   
 src/modules/admin          |     100 |    98.33 |     100 |     100 |                   
  admin.routes.ts           |     100 |      100 |     100 |     100 |                   
  attendees.service.ts      |     100 |      100 |     100 |     100 |                   
  checkIn.service.ts        |     100 |    97.29 |     100 |     100 | 127               
  stats.service.ts          |     100 |      100 |     100 |     100 |                   
 src/modules/auth           |   98.27 |    88.46 |     100 |   98.21 |                   
  auth.routes.ts            |     100 |      100 |     100 |     100 |                   
  auth.schemas.ts           |     100 |      100 |     100 |     100 |                   
  auth.service.ts           |   97.14 |      100 |     100 |   96.96 | 45                
  password.ts               |     100 |    66.66 |     100 |     100 | 10                
  passwordReset.notifier.ts |     100 |      100 |     100 |     100 |                   
  passwordReset.service.ts  |     100 |      100 |     100 |     100 |                   
  token.service.ts          |    90.9 |       60 |     100 |    90.9 | 27                
 src/modules/bookings       |   99.33 |    93.54 |     100 |     100 |                   
  booking.dto.ts            |     100 |      100 |     100 |     100 |                   
  booking.routes.ts         |     100 |      100 |     100 |     100 |                   
  booking.schemas.ts        |     100 |    83.33 |     100 |     100 | 20                
  booking.service.ts        |   98.76 |    93.02 |     100 |     100 | 35,62,149         
  calendar.ts               |     100 |      100 |     100 |     100 |                   
 src/modules/events         |    98.8 |    91.37 |     100 |   98.63 |                   
  event.dto.ts              |     100 |      100 |     100 |     100 |                   
  event.routes.ts           |     100 |      100 |     100 |     100 |                   
  event.schemas.ts          |     100 |    92.85 |     100 |     100 | 78                
  event.service.ts          |      98 |    90.47 |     100 |   97.59 | 98-99             
 src/modules/notifications  |   91.42 |       75 |      80 |   96.55 |                   
  email.ts                  |   91.66 |    66.66 |   77.77 |     100 | 33                
  noticeDate.ts             |     100 |      100 |     100 |     100 |                   
  notifier.ts               |   85.71 |      100 |      80 |   83.33 | 18                
 src/modules/promo          |   93.81 |     82.5 |   95.65 |   95.12 |                   
  promo.routes.ts           |     100 |      100 |     100 |     100 |                   
  promo.schemas.ts          |     100 |       50 |     100 |     100 | 37                
  promo.service.ts          |   89.65 |    82.35 |      90 |   91.48 | 24,52,71-72       
 src/modules/waitlist       |   97.33 |     92.3 |     100 |   98.41 |                   
  waitlist.routes.ts        |     100 |      100 |     100 |     100 |                   
  waitlist.service.ts       |   96.22 |    91.66 |     100 |   97.67 | 96                
 src/utils                  |     100 |       90 |     100 |     100 |                   
  asyncHandler.ts           |     100 |      100 |     100 |     100 |                   
  csv.ts                    |     100 |      100 |     100 |     100 |                   
  validation.ts             |     100 |       80 |     100 |     100 | 9                 
```
