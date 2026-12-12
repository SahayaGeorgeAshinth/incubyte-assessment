import { ErrorRequestHandler, RequestHandler } from 'express';
import { HttpError } from '../errors/HttpError';

/** Catch-all for requests that matched no route. */
export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({ error: `Route ${req.method} ${req.path} not found` });
};

function isMalformedJson(err: unknown): boolean {
  return (
    err instanceof SyntaxError && (err as SyntaxError & { type?: string }).type === 'entity.parse.failed'
  );
}

/**
 * Converts any thrown error into a consistent JSON response. Unexpected errors
 * are logged and hidden behind a generic message so internals never leak.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res
      .status(err.status)
      .json(err.details ? { error: err.message, details: err.details } : { error: err.message });
    return;
  }
  if (isMalformedJson(err)) {
    res.status(400).json({ error: 'Malformed JSON body' });
    return;
  }
  if ((err as { type?: string }).type === 'entity.too.large') {
    res.status(413).json({ error: 'Request body too large' });
    return;
  }
  if (process.env.NODE_ENV !== 'test') {
    console.error(err);
  }
  res.status(500).json({ error: 'Internal server error' });
};
