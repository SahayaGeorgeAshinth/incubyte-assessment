# 0005. Request IDs and graceful shutdown for operations

## Context

With continuous deployment, the live server is replaced on every merge to main. Requests that are in flight at that moment should not fail, and when something does go wrong, one user's report should lead straight to the matching log line.

## Decision

- **Request IDs.** Every response carries an `X-Request-Id` header. A safe ID from an upstream proxy (letters, digits, `.`, `_`, `-`, up to 64 characters) is kept so a request can be followed across systems; anything else is replaced with a new UUID, so the header cannot inject markup or fake log lines. A 500 response includes the ID in its body, and the error is logged as one JSON line with the ID, method and path, while internal details stay out of the response.
- **Graceful shutdown.** On `SIGTERM` or `SIGINT` the server stops accepting connections, lets open requests finish, closes the database pool and exits with code 0. A second signal is ignored, and if requests take longer than 10 seconds the process exits with code 1. Render's start command uses `exec` so Node receives the signal directly, and the Docker image already runs Node as the main process.

## Alternatives considered

- **A logging library such as pino.** Richer, but a new dependency for one log line; the JSON shape is compatible if it is added later.
- **OpenTelemetry tracing.** The right next step across several services, more than one service needs today.

## Consequences

- Deploys no longer cut off requests in progress, and support can ask a user for the ID shown with an error.
- The 10 second limit sits well inside Render's shutdown grace period.
