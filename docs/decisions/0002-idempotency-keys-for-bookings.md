# 0002. Make bookings safe to retry with idempotency keys

## Context

A double click, a flaky mobile connection or a client retry can send the same booking twice. Without protection the user is charged for, and holds, twice the seats.

## Decision

`POST /api/events/:id/bookings` accepts an optional `Idempotency-Key` header. A repeat of the same request with the same key returns the original booking with `Idempotent-Replayed: true` instead of booking again. A unique index on `(userId, idempotencyKey)` settles the race when two identical requests arrive together: the loser's transaction rolls back and it returns the winner's booking. Reusing a key with different details is refused rather than silently replayed.

## Alternatives considered

- **Disable the button in the UI only.** Helps, but does nothing for network retries or other clients.
- **Treat "same user, same event, same ticket count" as a duplicate.** Wrongly blocks someone who genuinely wants a second booking.
- **A separate idempotency table with stored responses.** More general, but more moving parts than one endpoint needs.

## Consequences

- Retries are safe without any locking in the application.
- Keys are kept for as long as the booking exists. A cleanup job would be needed if keys were used on many endpoints.
