import { RequestHandler, Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { parseOrThrow } from '../../utils/validation';
import { currentUser } from '../../middleware/auth';
import { loginSchema, registerSchema } from './auth.schemas';
import { AuthService } from './auth.service';

export function authRouter(service: AuthService, authenticate: RequestHandler): Router {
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

  router.get('/me', authenticate, (req, res) => {
    res.json({ user: currentUser(req) });
  });

  return router;
}
