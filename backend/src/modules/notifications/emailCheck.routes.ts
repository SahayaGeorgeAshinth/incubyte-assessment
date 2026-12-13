import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../../errors/HttpError';
import { currentUser } from '../../middleware/auth';
import { asyncHandler } from '../../utils/asyncHandler';
import { parseOrThrow } from '../../utils/validation';
import { EmailSender } from './email';

const emailCheckSchema = z.object({
  to: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: 'Must be a valid email address' }))
    .optional(),
});

export const EMAIL_NOT_SET_UP =
  'Email is not set up on the server: BREVO_API_KEY and EMAIL_FROM are not set, so links only go to the server log';

/**
 * Mounted at /api/admin/email-check behind `authenticate` and the admin role check.
 * Sends one test email and answers with the email service's own reason when it fails,
 * so an admin can see why mail isn't arriving without reading the server log.
 */
export function emailCheckRouter(sender: EmailSender | undefined): Router {
  const router = Router();
  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const { to } = parseOrThrow(emailCheckSchema, req.body);
      if (!sender) throw new HttpError(503, EMAIL_NOT_SET_UP);
      const admin = currentUser(req);
      const recipient = to ?? admin.email;
      try {
        await sender.send({
          to: { name: admin.name, email: recipient },
          subject: 'TicketHive test email',
          text: `This is a test email from TicketHive, sent by ${admin.email} to check that email delivery works.\n\nTicketHive`,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        throw new HttpError(
          502,
          message.startsWith('Brevo refused') ? message : `Could not reach the email service: ${message}`,
        );
      }
      res.json({ sent: true, to: recipient });
    }),
  );
  return router;
}
