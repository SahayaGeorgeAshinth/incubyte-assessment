# Event Ticket Booking API contract (backend thread, v1)

Base path `/api`, JSON in and out. Auth: `Authorization: Bearer <jwt>` (JWT, 1h expiry, HS256).
CORS: origins from `CORS_ORIGIN` (comma separated), default `http://localhost:5173`.

## Errors
Every error: `{ "error": string, "details"?: [{ "path": string, "message": string }] }`
Status codes: 400 validation, 401 missing/invalid token or bad credentials, 403 not admin / not owner,
404 not found, 409 conflict (duplicate email, duplicate event code, not enough seats, already cancelled,
event already started), 429 rate limited (extras thread), 500 unexpected.

## Types
```
User    = { id: string, name: string, email: string, role: "USER" | "ADMIN" }
Event   = { id: string, code: string, name: string, venue: string,
            category: "CONCERT" | "CONFERENCE" | "SPORTS" | "THEATRE" | "OTHER",
            dateTime: ISO string, price: number (2dp), seatsAvailable: number,
            createdAt: ISO string, updatedAt: ISO string }
Booking = { id: string, userId: string, eventId: string, tickets: number,
            totalPrice: number (2dp, price at booking time * tickets), bookedAt: ISO string,
            status: "CONFIRMED" | "CANCELLED", cancelledAt: ISO string | null, event: Event }
```
Category input is case-insensitive ("concert" works). Event codes are trimmed and upper-cased, unique
case-insensitively.

## Auth (public)
- `POST /api/auth/register` `{ name, email, password }` -> 201 `{ token, user }`.
  name 1-100 chars, valid email (lower-cased), password 8-72 chars with a letter and a digit.
  Everyone registers as USER; admins come from the seed (`ADMIN_EMAIL`/`ADMIN_PASSWORD`).
- `POST /api/auth/login` `{ email, password }` -> 200 `{ token, user }`; 401 "Invalid email or password".
- `GET /api/auth/me` -> 200 `{ user }` (protected).

## Events (protected; any logged-in user can read)
- `GET /api/events` -> 200 `Event[]` upcoming only (dateTime > now), sorted by dateTime asc.
- `GET /api/events/search?name&venue&category&from&to&minPrice&maxPrice` -> 200 `Event[]`.
  name/venue: case-insensitive contains. from/to: ISO dates, inclusive. Upcoming only unless
  `includePast=true`. 400 if from > to or minPrice > maxPrice or values invalid.
- `GET /api/events/:id` -> 200 `Event` | 404.
- `POST /api/events` (admin) `{ code, name, venue, category, dateTime, price, seatsAvailable }` -> 201 `Event`.
  dateTime must be in the future, price >= 0, seatsAvailable integer >= 0.
- `PUT /api/events/:id` (admin) any subset of the create fields -> 200 `Event`. 409 on duplicate code.
- `DELETE /api/events/:id` (admin) -> 204. 409 if it has confirmed bookings for an upcoming event.
- `POST /api/events/:id/add-seats` (admin) `{ seats }` integer 1..100000 -> 200 `Event`.

## Bookings (protected)
- `POST /api/events/:id/book` `{ tickets }` integer >= 1 (max 10 per booking) -> 201 `Booking`.
  409 if not enough seats or event started. Seats decrement is atomic (conditional UPDATE in a transaction).
- `GET /api/bookings/me` -> 200 `Booking[]` newest first, each with `event`.
- `POST /api/bookings/:id/cancel` -> 200 `Booking` (status CANCELLED, seats returned).
  403 if not owner, 409 if already cancelled or event started, 404 if not found.
