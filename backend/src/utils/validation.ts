import { z } from 'zod';
import { BadRequestError } from '../errors/HttpError';

/**
 * Validates untrusted input against a schema and returns the typed, parsed
 * value. Throws a 400 listing every invalid field otherwise.
 */
export function parseOrThrow<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input ?? {});
  if (!result.success) {
    throw new BadRequestError(
      'Validation failed',
      result.error.issues.map((issue) => ({
        path: issue.path.join('.') || '(root)',
        message: issue.message,
      })),
    );
  }
  return result.data;
}
