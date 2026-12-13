# Event Ticket Booking API contract (backend thread, v1)

Base path `/api`, JSON in and out. Auth: `Authorization: Bearer <jwt>` (JWT, 1h expiry, HS256).
CORS: origins from `CORS_ORIGIN` (comma separated), default `http://localhost:5173`.

## Errors
Every error: `{ "error": string, "details"?: [{ "path": string, "message": string }] }`
Status codes: 400 validation, 401 missing/invalid token or bad credentials, 403 not admin / not owner,
404 not found, 409 conflict (duplicate email, duplicate event code, not enough seats, already cancelled,
event already started, per-person ticket cap, seat cap), 422 Idempotency-Key reused for a different request,
429 rate limited, 500 unexpected (body `{ "error": "Internal server error", "requestId": string }`).

Every response carries an `X-Request-Id` header (readable from the browser). Send your own safe ID
(letters, digits, `.`, `_`, `-`, up to 64 characters) to have it kept; anything else is replaced with a UUID.
The same ID appears in the server's JSON error log line.

## Types
```
User    = { id: string, name: string, email: string, role: "USER" | "ADMIN" }
Event   = { id: string, code: string, name: string, venue: string,
            category: "CONCERT" | "CONFERENCE" | "SPORTS" | "THEATRE" | "OTHER",
            dateTime: ISO string, price: number (2dp), seatsAvailable: number,
            cancelledAt: ISO string | null, cancellationReason: string | null,
            createdAt: ISO string, updatedAt: ISO string }
Booking = { id: string, userId: string, eventId: string, tickets: number,
            totalPrice: number (2dp, price at booking time * tickets, less any discount),
            discount: number (2dp), promoCode: string | null, bookedAt: ISO string,
            status: "CONFIRMED" | "CANCELLED", cancelledAt: ISO string | null, event: Event }
```
Category input is case-insensitive ("concert" works). Event codes are trimmed and upper-cased, unique
case-insensitively.

## Health (public)
- `GET /api/health` -> 200 `{ status: "ok" }`.
- `GET /api/version` -> 200 `{ commit }`, the git commit Render built the running server from (`null` outside
  Render). The deploy job polls it to confirm a merge is live.

## Auth (public)
- `POST /api/auth/register` `{ name, email, password }` -> 201 `{ token, user }`.
  name 1-100 chars, valid email (lower-cased), password 8-72 chars with a letter and a digit.
  Everyone registers as USER; admins come from the seed (`ADMIN_EMAIL`/`ADMIN_PASSWORD`).
- `POST /api/auth/login` `{ email, password }` -> 200 `{ token, user }`; 401 "Invalid email or password".
- `GET /api/auth/me` -> 200 `{ user }` (protected).
- `POST /api/auth/forgot-password` `{ email }` -> 202 `{ message, emailDelivery }`, the same answer whether or not
  the account exists. The reset link (`<APP_URL>/reset-password?token=...`, valid 30 minutes, single use) is emailed
  through Brevo when `BREVO_API_KEY` and `EMAIL_FROM` are set (`emailDelivery: true`). Without them it is written to
  the server log, `emailDelivery` is `false` and the message says no link will arrive.
- `POST /api/auth/reset-password` `{ token, password }` -> 200 `{ message }`; 400 "This reset link is invalid or has
  expired". Signs out every existing session.
- `POST /api/auth/change-password` (protected) `{ currentPassword, newPassword }` -> 200 `{ token, user }`.
  400 if the current password is wrong or the new one is the same. Other sessions stop working.
- Login, register and the three password routes share the strict auth rate limit.

## Events (protected; any logged-in user can read)
- `GET /api/events` -> 200 `Event[]` upcoming only (dateTime > now), sorted by dateTime asc.
- `GET /api/events/search?name&venue&category&from&to&minPrice&maxPrice` -> 200 `Event[]`.
  name/venue: case-insensitive contains. from/to: ISO dates, inclusive. Upcoming only unless
  `includePast=true`. 400 if from > to or minPrice > maxPrice or values invalid.
- `GET /api/events/:id` -> 200 `Event` | 404.
- `POST /api/events` (admin) `{ code, name, venue, category, dateTime, price, seatsAvailable }` -> 201 `Event`.
  dateTime must be in the future, price >= 0, seatsAvailable integer >= 0.
- `PUT /api/events/:id` (admin) any subset of the create fields -> 200 `Event`. 409 on duplicate code, or once the
  event has started (a started event can no longer be edited).
- `DELETE /api/events/:id` (admin) -> 204. 409 if it has confirmed bookings for an upcoming event.
- `POST /api/events/:id/add-seats` (admin) `{ seats }` integer 1..100000 -> 200 `Event`.
  409 if the event has started or the total would pass 1,000,000 seats.
- `POST /api/events/:id/cancel` (admin) `{ reason? }` (max 500, trimmed, one line) -> 200 `{ event, cancelledBookings,
  releasedTickets }`. Cancels every confirmed booking, releases the seats, clears the waitlist and notifies those
  people. 404 unknown event; 409 if already cancelled or started. Cancelled events are left out of the list and
  search (unless `includePast=true`), and editing, adding seats, booking and check-in return 409.
- `POST /api/events/:id/promo-check` `{ code, tickets }` -> 200 `{ code, percentOff, subtotal, discount, total }`.
  404 unknown event; 409 if cancelled or started; 400 with the reason if the code can't be used.

## Waitlist (protected)
- `POST /api/events/:id/waitlist` -> 201 `{ eventId, position, joinedAt }` (200 with the same place if already on
  it). 409 if seats are available, the event is cancelled or started, or you already hold 10 tickets for it.
- `DELETE /api/events/:id/waitlist` -> 204; 404 if you are not on it.
- `GET /api/waitlist/me` -> 200 `[{ eventId, position, joinedAt, event }]` for upcoming events.
- When seats come back (a cancellation, added seats or an edit that raises seats), everyone waiting is notified in
  join order and the waitlist is cleared; seats go to whoever books first.
- Notices (event cancelled, seats free) go through a `Notifier`: the `EmailNotifier` (Brevo) when `BREVO_API_KEY` and
  `EMAIL_FROM` are set, otherwise the `LogNotifier`, which writes each notice to the server log.

## Bookings (protected)
- `POST /api/events/:id/book` `{ tickets, promoCode? }` integer >= 1 (max 10 per booking) -> 201 `Booking`.
  A promo code is applied to the total and one use is spent; 400 with the reason if it can't be used. Booking
  removes you from that event's waitlist.
  409 if not enough seats, event started, or the person would hold more than 10 confirmed tickets for the event.
  Seats decrement is atomic (conditional UPDATE in a transaction).
  Optional header `Idempotency-Key` (1-100 of letters, digits, `- _ . :`): a repeat with the same key returns the
  original booking with 200 and `Idempotent-Replayed: true`; the same key with a different event, ticket count or
  promo code is 422.
- `GET /api/bookings/me` -> 200 `Booking[]` newest first, each with `event`.
- `POST /api/bookings/:id/cancel` -> 200 `Booking` (status CANCELLED, seats returned).
  403 if not owner, 409 if already cancelled or event started, 404 if not found.
- `GET /api/bookings/:id/calendar.ics` -> 200 `text/calendar` file for the booking (owner only; 403 / 404).
- Bookings carry `checkedInAt` (null until the guest is checked in at the door). Cancelling a checked-in booking
  is 409.

## Admin (admin only)
- `GET /api/admin/stats` -> 200 sales totals and per-event figures.
- `POST /api/admin/email-check` `{ to? }` -> 200 `{ sent, to }` after sending a test email (to the admin by default); 502 with the email service's own reason when it refuses; 503 when email isn't set up.
- `GET /api/admin/events/:id/attendees` -> 200 `{ event, totalTickets, attendees: [{ bookingId, name, email,
  tickets, bookedAt }] }` for confirmed bookings, oldest first. `?format=csv` returns `text/csv` with formula
  injection neutralised. 404 if the event does not exist; 400 for another format. Each attendee also has
  `checkedInAt`, the list has `checkedInTickets`, and the CSV ends with a "Checked in at" column.
- `POST /api/admin/events/:id/check-in` with `{ "code": "..." }` -> 200 `{ result, ticket: { bookingId, ref, name,
  email, tickets, checkedInAt }, totals: { checkedInTickets, totalTickets } }`. `code` is the QR link
  (`https://<site>/check-in/<booking id>`, any host; only the booking id is read, and a query or extra path is
  refused), the older QR text (`TICKETHIVE:<booking id>`), the bare booking id or the 8-character reference, in
  any letter case. `result` is
  `CHECKED_IN`, or `ALREADY_CHECKED_IN` with the first check-in time. 400 for an empty code or one that isn't a
  TicketHive ticket; 404 for an unknown event or no matching booking for this event; 409 for a cancelled booking,
  a ticket for another event, a reference shared by two bookings, or more than 24 hours after the start.
- `GET /api/admin/tickets/:bookingId` -> 200 `{ ticket: { bookingId, ref, name, email, tickets, status,
  checkedInAt }, event: { id, code, name, venue, dateTime, cancelledAt } }`. What door staff see after opening a
  ticket link; it only reads, so opening a link never checks anyone in. 404 if no booking matches.
- `DELETE /api/admin/events/:id/check-in/:bookingId` -> 200, same shape with `result: "NOT_CHECKED_IN"`; undoes a
  mistaken check-in. 404 if the booking is not for this event.
- `GET /api/admin/promo-codes` -> 200 `PromoCode[]` newest first: `{ id, code, percentOff, eventId, eventName,
  maxUses, usedCount, expiresAt, active, createdAt }`.
- `POST /api/admin/promo-codes` `{ code, percentOff, eventId?, maxUses?, expiresAt? }` -> 201 `PromoCode`. Code 3-32
  letters, digits, `-` or `_` (stored upper-case), 1-100 whole percent, uses >= 1, expiry in the future. 404 unknown
  event; 409 duplicate code.
- `POST /api/admin/promo-codes/:id/deactivate` -> 200 `PromoCode` with `active: false`; 404 if not found.
- `GET /api/admin/stats` events also carry `cancelled` and `waitlisted`, and totals carry `waitlisted`.
