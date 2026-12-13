import { randomUUID } from 'node:crypto';
import { RequestHandler } from 'express';

export const REQUEST_ID_HEADER = 'X-Request-Id';

// Letters, digits, dot, dash and underscore only, so a client cannot inject
// markup or fake log lines through the header.
const SAFE_ID = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * Gives every request an ID, returned in the X-Request-Id header and kept in
 * res.locals.requestId. A safe ID from an upstream proxy is kept so one
 * request can be followed across systems; anything else is replaced.
 */
export function requestId(): RequestHandler {
  return (req, res, next) => {
    const incoming = req.get(REQUEST_ID_HEADER);
    const id = incoming && SAFE_ID.test(incoming) ? incoming : randomUUID();
    res.locals.requestId = id;
    res.set(REQUEST_ID_HEADER, id);
    next();
  };
}
