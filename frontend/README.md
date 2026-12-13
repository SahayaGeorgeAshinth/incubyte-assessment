# TicketHive frontend

React 19 + Vite + TypeScript + Tailwind CSS v4 single-page app for the Event Ticket Booking System.
It talks to the backend in `../backend` using the contract in the project's API contract.

## Run it

```bash
cp .env.example .env        # VITE_API_URL defaults to http://localhost:4000/api
npm install
npm run dev                 # http://localhost:5173
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server on port 5173 |
| `npm test` | Vitest + Testing Library (215 tests) |
| `npm run coverage` | Tests with V8 coverage (~94% lines) |
| `npm run typecheck` | `tsc -b` |
| `npm run build` | Type-check and production build to `dist/` |
| `npm run lint` | oxlint |

## Features

- **Auth**: register and login with client-side validation that mirrors the server rules, password
  strength meter, show/hide password, JWT session with automatic logout at token expiry, logout on any
  401, logout synced across tabs, safe "return to where you were" redirect (no open redirects).
  Forgot password and reset screens, and an Account page to change the password (other devices are signed out).
- **Events dashboard**: debounced name search, venue, category, date range and price range filters,
  "include past events", sorting, shareable URLs (filters live in the query string), loading skeletons,
  empty and error states with retry.
- **Booking**: quantity picker with +/- buttons capped at seats left and the 10-per-booking limit,
  live total, Book disabled (with reason) when sold out or already started, conflict (409) handling
  that refreshes the list, double-submit protection, and an `Idempotency-Key` per request that is reused on
  retry so a lost response can never book twice.
- **My bookings**: Upcoming / Past / Cancelled tabs, confirm-before-cancel, Cancel disabled once the
  event has started, booking reference and totals, "Add to calendar" (.ics download) for confirmed bookings, a "Google Calendar" link for
  upcoming ones, and a QR e-ticket that shows when it was used. Cancel is disabled once the guest is checked in.
- **Admin** (role `ADMIN` only): event table with stats, create / edit (sends only changed fields) /
  delete with confirmation, add seats, server field errors mapped onto the form (e.g. duplicate code), and an
  attendee list per event with CSV download and who has arrived, and a door check-in screen per event that works
  with keyboard-style QR scanners, shows a running count and can undo a mistaken check-in. The ticket QR holds a
  link, so an admin's phone camera opens `/check-in/:bookingId` with the guest, seats and event and one
  "Check in" button.
- **Accessibility and responsiveness**: labelled inputs with linked error messages, focus-trapped modals
  with Escape to close and an inert background, skip link, keyboard-friendly tabs, mobile menu and
  bottom-sheet dialogs.

## Design principles

- **One accent colour** (indigo) reserved for primary actions; neutral slate for everything else; green,
  amber and red only for status (seats left, low, sold out, cancelled).
- **Contrast**: body and helper text is slate-500 or darker on white (WCAG AA, 4.5:1 or better).
- **Type and spacing**: Inter, a small type scale (12/14/16/18/24/30px), tabular numbers for prices and
  counts, spacing on a 4/8px grid.
- **Touch targets**: buttons and inputs are 44px tall on touch screens, 40px on desktop.
- **Hierarchy**: one primary button per card; a calendar-style date block makes dates scannable.
- **Consistent icons**: a single outline SVG icon set instead of emoji, which render differently per OS.
- **Recognition over recall**: active filters show as removable chips; filters also live in the URL.
- **Feedback**: skeletons while loading, toasts on success, inline field errors, empty and error states
  with a next step.
- **Motion** is minimal and respects `prefers-reduced-motion`.

## Structure

```
src/
  api/          fetch client (errors, auth header, 401 handling) and typed endpoints
  auth/         session storage, AuthContext, route guards
  components/   Layout, EventCard, BookingModal, EventFormModal, Modal, Toast, ui primitives
  lib/          pure, unit-tested rules: availability, ticket validation, form validation, filters, formatting
  pages/        Events, My bookings, Admin, Login/Register, 404
  test/         test setup and helpers (mock API router, fixtures)
```

Business rules live in `src/lib` as pure functions so they are tested in isolation; pages are tested
end-to-end through the router with a mocked `fetch`.

## Screenshots

| | |
| --- | --- |
| ![Events](docs/screenshots/events-desktop.png) | ![Admin](docs/screenshots/admin-desktop.png) |
| ![Login](docs/screenshots/login-desktop.png) | ![Booking on mobile](docs/screenshots/book-mobile.png) |
