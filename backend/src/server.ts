import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './lib/prisma';
import { createShutdown } from './lib/shutdown';

const app = createApp();

const server = app.listen(env.port, () => {
  console.log(`Event Ticket Booking API listening on http://localhost:${env.port}`);
});

const shutdown = createShutdown({
  server,
  db: prisma,
  timeoutMs: 10_000,
  exit: (code) => process.exit(code),
  log: (message) => console.log(message),
});
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
