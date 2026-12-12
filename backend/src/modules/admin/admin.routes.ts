import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { StatsService } from './stats.service';

/** Mounted under /api/admin behind `authenticate` and the admin role check. */
export function adminRouter(stats: StatsService): Router {
  const router = Router();
  router.get(
    '/stats',
    asyncHandler(async (_req, res) => {
      res.json(await stats.overview());
    }),
  );
  return router;
}
