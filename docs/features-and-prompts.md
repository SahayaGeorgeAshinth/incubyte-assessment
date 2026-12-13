# Features and prompts

One page with everything TicketHive does and the prompts I gave the AI to build it. The full, unedited chat
transcripts are in [`prompts/`](../prompts/), and [prompting-playbook.md](prompting-playbook.md) explains the
rules behind each prompt. Live demo: https://tickethive-sl09.onrender.com

## Features

### Core (from the brief)

- **Accounts and roles:** register, log in with a JWT, and two roles, user and admin.
- **Events:** admins create, edit and delete events with a unique code, name, category, venue, date, price and
  seats. Everyone can list events and search by name, venue, category, date range and price range.
- **Booking:** users book tickets for an event; the booking is refused with a clear error when there aren't
  enough seats, the event has started or the input is invalid. Seats can never be oversold, even under parallel
  requests.
- **My bookings and cancellation:** users see their bookings and cancel their own, once, before the event starts;
  the seats go back on sale.
- **Admin seat additions:** admins add seats to an upcoming event.

### Advanced

- **Duplicate-proof booking:** an `Idempotency-Key` header makes a retried booking return the first one instead
  of booking twice.
- **Forgot password and reset:** a single-use reset link that expires in 30 minutes, emailed through Brevo.
- **Change password:** changing it signs out every other device.
- **Per-person ticket cap:** each person can hold at most 10 tickets per event.
- **Calendar:** download an `.ics` file or add the event to Google Calendar.
- **QR e-tickets and door check-in:** each booking has a QR ticket; staff scan it or type its code at the door,
  and a ticket can't be checked in twice.
- **Attendee list with CSV export** for admins.
- **Organiser cancels an event:** bookings are cancelled, seats are released and guests get an email.
- **Waitlist for sold-out events:** people on the list get an email when seats free up.
- **Promo codes:** percentage discounts, optionally limited to one event, a number of uses or an expiry date,
  with a live price preview.
- **Admin sales dashboard:** revenue, tickets sold, occupancy and bookings, in total and per event.
- **Email delivery check:** a "Send test email" button on the sales dashboard shows the email service's own reason
  when an email is refused.

### Quality and operations

- Test-first history: `test: ... (red)` commits before `feat: ... (green)`. 366 backend tests against a real
  PostgreSQL database and 215 frontend tests, with about 98% backend line coverage.
- Stress tests that fire parallel bookings, cancellations and seat additions and prove seats never go negative.
- Security: bcrypt passwords, HS256-only JWTs, role checked on every request, Helmet headers, rate limiting,
  database CHECK constraints and a non-root Docker image.
- Interactive API docs at `/api/docs`, kept in sync with the routes by a test.
- Request IDs in every response and log line, and graceful shutdown on deploys.
- One-command Docker Compose, GitHub Actions CI with coverage, and automatic deploys to Render once every check
  passes.

### Fixed in the final retest (13 Dec 2026)

- Admins could still edit an event after it had started; the API now refuses with a 409 and the Edit button is
  disabled.
- The API docs promised notices that only reached the server log; they now match what the server does.
- Password reset links, cancellation notices and waitlist notices now go out as real email through Brevo.
- Render never deployed by itself because it waited on a check that never finished; CI now deploys through
  Render's deploy hook and waits until the live site runs the new commit.

## Prompts I gave

Copied exactly from the project chat, typos included, in the order I sent them.

### Building the project (12-13 Dec 2026)

1. "i want this to be done and incubyt emust see my assessment and must take me for thier job vacancy position
   like i must be hired by them, handle all the edge cases test the code and fix bugs and have new more
   additional features and again test and fix bugs until all bugs are fixed"
2. "run the entire code and project completely in claude cloud and once the entire porject is finished and
   verified you can have a copy in my local storage."
3. "you can create a github repo and push this there, name that repo as Incubyte Assessment or as they mentioned
   in mails and their instructions"
4. "make sure the ui is simple modern and use styling theories and rules for better ui/ux"
5. "Yeah you do that all by yourself"
6. "What are left now?"
7. "Check 2 and update now"

### Final retest and fixes (13 Dec 2026)

1. "can you test the entire assessment once again and finish all incomplete broken code features?"
2. "find bugs and report me first then we can proceed with fixing"
3. "Push the fixes"
4. "even the forgot button itself is not working properlly the mails are not sending, why can;t you find that?
   which model are you using?"
5. "Build it"
6. "Merge it"
7. "why always manul deploy wy automatic is not working find and fix hat"
8. "Merge it"
9. "still the mail is not comming"
10. "check by yourself"
11. "Yes" (to merging the test email check)
12. "yeah working now, fix all the bugs and brokem codes and push them all to git and also gimme those features
    list alogn with prompt you had given to incubyte in readme or in a file you know that right? which you had in
    this assessment at the very last, i'll share you the claude data so that you caht have those prompt in chats,
    can you get me? finish them all by 9pm"

Short replies such as "done" and "added" (telling the AI I had finished a step in Render, GitHub or Brevo) are
left out here and are in the transcripts.
