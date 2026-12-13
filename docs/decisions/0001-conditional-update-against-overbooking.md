# 0001. Prevent overbooking with one conditional update

## Context

Many people can try to book the last seats of an event at the same moment. A "read seats, check, then write" flow lets two requests both see enough seats and both succeed, so the event is oversold.

## Decision

Booking reserves seats with a single conditional statement inside a transaction:

```ts
tx.event.updateMany({
  where: { id, cancelledAt: null, dateTime: { gt: now }, seatsAvailable: { gte: tickets } },
  data: { seatsAvailable: { decrement: tickets } },
});
```

If no row changes, the booking is refused and a second read explains why (sold out, too few seats, past or cancelled). The update also locks the event row, so the per-person limit and promo code checks that follow run against final numbers. A database `CHECK (seats_available >= 0)` is the last line of defence.

## Alternatives considered

- **`SELECT ... FOR UPDATE`, then update.** Correct, but two round trips while holding the lock, and easy to break if someone later forgets the lock.
- **Serializable isolation.** Correct, but conflicts surface as retryable errors that every caller must handle, and it slows unrelated work.
- **A lock in the Node process.** Breaks as soon as there is more than one server instance.

## Consequences

- Correctness rests on the database, not on application timing. Concurrency tests fire dozens of parallel bookings, cancellations and seat changes and check that `seats available + confirmed tickets == capacity`.
- Very popular events serialise on one row. That is acceptable at this scale; a queue or seat sharding would be the next step for flash sales.
