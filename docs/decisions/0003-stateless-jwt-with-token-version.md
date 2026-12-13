# 0003. Stateless JWTs, revoked by a per-user token version

## Context

The API needs authentication that works behind a load balancer without shared session storage, but a changed password or a demoted admin must lose access straight away. Plain JWTs stay valid until they expire.

## Decision

Tokens are short-lived (1 hour by default), signed with HS256 only, and carry the user's `tokenVersion`. Every request loads the user, re-checks the role from the database, and rejects a token whose version no longer matches. Changing or resetting a password increments the version, which signs out every other device at once.

## Alternatives considered

- **Server-side sessions.** Simple to revoke, but needs sticky sessions or a shared store such as Redis.
- **Plain JWTs with a deny list.** Needs a store anyway, and the list grows with every logout.
- **Refresh tokens.** Better for long sessions; left out to keep the kata focused (see "What I'd do with more time" in the README).

## Consequences

- One indexed user lookup per request, which also gives immediate role changes.
- The token is kept in `localStorage`, which an XSS bug could read. The strict Content Security Policy from Helmet reduces that risk; an httpOnly cookie with CSRF protection would remove it.
