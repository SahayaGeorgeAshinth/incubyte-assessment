# 0004. Exact decimal money and a price snapshot on each booking

## Context

Floating-point numbers cannot represent most prices exactly (0.1 + 0.2 is not 0.3), and an admin can change an event's price after people have booked.

## Decision

Prices, totals and discounts are PostgreSQL `DECIMAL` columns, handled with Prisma's `Decimal` type, never JavaScript `number`. Each booking stores `unitPrice`, `discount` and `totalPrice` as they were at booking time, and the sales dashboard sums those stored values.

## Alternatives considered

- **Integer cents.** Also exact, but every input and output needs converting, and mistakes are easy to miss.
- **Read the event's current price when reporting.** Simpler schema, but a price change would rewrite history and the revenue numbers.

## Consequences

- Revenue and receipts stay correct after price changes and promo codes.
- All arithmetic happens on exact decimals in the database layer; amounts are turned into JSON numbers only at the edge (the response DTOs), where two decimal places fit safely in a double.
