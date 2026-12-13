import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/asyncHandler';
import { parseOrThrow } from '../../utils/validation';
import { AttendeesService, attendeesToCsv } from './attendees.service';
import { StatsService } from './stats.service';
import { CheckInService } from './checkIn.service';

const attendeesQuerySchema = z.object({
  format: z.enum(['json', 'csv'], { error: 'Format must be json or csv' }).default('json'),
});

/** Mounted under /api/admin behind `authenticate` and the admin role check. */
export function adminRouter(
  stats: StatsService,
  attendees: AttendeesService,
  checkIns: CheckInService,
): Router {
  const router = Router();
  router.get(
    '/stats',
    asyncHandler(async (_req, res) => {
      res.json(await stats.overview());
    }),
  );

  router.get(
    '/events/:id/attendees',
    asyncHandler(async (req, res) => {
      const { format } = parseOrThrow(attendeesQuerySchema, req.query);
      const list = await attendees.forEvent(req.params.id);
      if (format === 'json') {
        res.json(list);
        return;
      }
      res
        .set({
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="attendees-${list.event.code}.csv"`,
          'Cache-Control': 'no-store',
        })
        .send(attendeesToCsv(list));
    }),
  );

  router.post(
    '/events/:id/check-in',
    asyncHandler(async (req, res) => {
      // express.json always leaves an object here; the service validates the code itself.
      const { code } = req.body as { code?: unknown };
      res.json(await checkIns.checkIn(req.params.id, code));
    }),
  );

  router.get(
    '/tickets/:bookingId',
    asyncHandler(async (req, res) => {
      res.set('Cache-Control', 'no-store').json(await checkIns.lookup(req.params.bookingId));
    }),
  );

  router.delete(
    '/events/:id/check-in/:bookingId',
    asyncHandler(async (req, res) => {
      res.json(await checkIns.undo(req.params.id, req.params.bookingId));
    }),
  );
  return router;
}
