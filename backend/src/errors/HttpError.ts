/** Detail for a single invalid field, returned to clients on validation errors. */
export interface ErrorDetail {
  path: string;
  message: string;
}

/**
 * An error that maps directly to an HTTP response. Services throw these and the
 * error-handling middleware turns them into `{ error, details? }` JSON bodies.
 */
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: ErrorDetail[],
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class BadRequestError extends HttpError {
  constructor(message: string, details?: ErrorDetail[]) {
    super(400, message, details);
  }
}

export class UnauthorizedError extends HttpError {
  constructor(message = 'Authentication required') {
    super(401, message);
  }
}

export class ForbiddenError extends HttpError {
  constructor(message = 'You do not have permission to perform this action') {
    super(403, message);
  }
}

export class NotFoundError extends HttpError {
  constructor(message: string) {
    super(404, message);
  }
}

export class ConflictError extends HttpError {
  constructor(message: string) {
    super(409, message);
  }
}

/** The request is well-formed but conflicts with how its idempotency key was first used. */
export class UnprocessableEntityError extends HttpError {
  constructor(message: string) {
    super(422, message);
  }
}
