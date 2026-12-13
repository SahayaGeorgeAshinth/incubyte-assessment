import { RequestHandler, Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { parseOrThrow } from '../../utils/validation';
import { currentUser } from '../../middleware/auth';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from './auth.schemas';
import { AuthService } from './auth.service';
import { PasswordResetService } from './passwordReset.service';

const RESET_SENT = 'If an account exists for that email, we have sent a password reset link to it.';
const RESET_NOT_EMAILED =
  "Email isn't switched on for this site yet, so no reset link will arrive. Please contact the event team to get back in.";

export function authRouter(
  service: AuthService,
  resets: PasswordResetService,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.post(
    '/register',
    asyncHandler(async (req, res) => {
      res.status(201).json(await service.register(parseOrThrow(registerSchema, req.body)));
    }),
  );

  router.post(
    '/login',
    asyncHandler(async (req, res) => {
      res.json(await service.login(parseOrThrow(loginSchema, req.body)));
    }),
  );

  router.post(
    '/forgot-password',
    asyncHandler(async (req, res) => {
      await resets.requestReset(parseOrThrow(forgotPasswordSchema, req.body).email);
      // Same answer whether or not the account exists, but never claim an email was sent when none can be.
      res
        .status(202)
        .json(
          resets.deliversEmail
            ? { message: RESET_SENT, emailDelivery: true }
            : { message: RESET_NOT_EMAILED, emailDelivery: false },
        );
    }),
  );

  router.post(
    '/reset-password',
    asyncHandler(async (req, res) => {
      const { token, password } = parseOrThrow(resetPasswordSchema, req.body);
      await resets.resetPassword(token, password);
      res.json({ message: 'Your password has been reset. You can now log in.' });
    }),
  );

  router.post(
    '/change-password',
    authenticate,
    asyncHandler(async (req, res) => {
      res.json(
        await service.changePassword(currentUser(req).id, parseOrThrow(changePasswordSchema, req.body)),
      );
    }),
  );

  router.get('/me', authenticate, (req, res) => {
    res.json({ user: currentUser(req) });
  });

  return router;
}
