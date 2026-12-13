import express, { Router } from 'express';
import path from 'path';

/**
 * Serves a built single-page app (e.g. frontend/dist) so the API and website can
 * run as one service on one origin. Fingerprinted assets are cached for a year;
 * any other non-API GET falls back to index.html for client-side routing.
 */
export function staticSite(dir: string): Router {
  const root = path.resolve(dir);
  const router = Router();
  router.use(
    '/assets',
    express.static(path.join(root, 'assets'), { immutable: true, maxAge: '1y' }),
    (_req, res) => {
      res.status(404).end(); // a missing asset must not get the HTML shell
    },
  );
  router.use(express.static(root, { index: 'index.html', maxAge: 0 }));
  router.get(/^\/(?!api(\/|$)).*/, (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(root, 'index.html'));
  });
  return router;
}
