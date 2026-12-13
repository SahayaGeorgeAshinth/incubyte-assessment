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

export interface ErrorLogEntry {
  requestId?: string;
  method: string;
  path: string;
  error: unknown;
}

/** Writes one JSON line per unexpected error, so logs can be searched by request ID. */
const defaultLog = (entry: ErrorLogEntry): void => {
  if (process.env.NODE_ENV === 'test') return;
  const { error, ...rest } = entry;
  const detail =
    error instanceof Error ? { message: error.message, stack: error.stack } : { message: String(error) };
  console.error(JSON.stringify({ level: 'error', time: new Date().toISOString(), ...rest, ...detail }));
};

/**
 * Converts any thrown error into a consistent JSON response. Unexpected errors
 * are logged with the request ID and hidden behind a generic message so
 * internals never leak; the user gets the request ID to quote to support.
 */
export function createErrorHandler({ log = defaultLog }: { log?: (entry: ErrorLogEntry) => void } = {}) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const handler: ErrorRequestHandler = (err, req, res, _next) => {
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
    const requestId: string | undefined = res.locals.requestId;
    log({ requestId, method: req.method, path: req.path, error: err });
    res
      .status(500)
      .json(requestId ? { error: 'Internal server error', requestId } : { error: 'Internal server error' });
  };
  return handler;
}

export const errorHandler = createErrorHandler();
