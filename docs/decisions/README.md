# Decision records

Short notes on the choices that shape this app: the problem, what was chosen, what else was considered and what it costs. Each one is written so a reviewer can disagree with a specific trade-off rather than guess at intent.

| # | Decision | Status |
| --- | --- | --- |
| [0001](0001-conditional-update-against-overbooking.md) | Prevent overbooking with one conditional update | Accepted |
| [0002](0002-idempotency-keys-for-bookings.md) | Make bookings safe to retry with idempotency keys | Accepted |
| [0003](0003-stateless-jwt-with-token-version.md) | Stateless JWTs, revoked by a per-user token version | Accepted |
| [0004](0004-decimal-money-and-price-snapshot.md) | Exact decimal money and a price snapshot on each booking | Accepted |
| [0005](0005-request-ids-and-graceful-shutdown.md) | Request IDs and graceful shutdown for operations | Accepted |
