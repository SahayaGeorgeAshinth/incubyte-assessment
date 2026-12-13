import { createShutdown } from '../../src/lib/shutdown';

function fakes(options: { closeError?: Error; disconnectError?: Error; closeNever?: boolean } = {}) {
  const calls: string[] = [];
  const server = {
    close: jest.fn((done: (err?: Error) => void) => {
      calls.push('close');
      if (!options.closeNever) done(options.closeError);
    }),
  };
  const db = {
    $disconnect: jest.fn(async () => {
      calls.push('disconnect');
      if (options.disconnectError) throw options.disconnectError;
    }),
  };
  const exit = jest.fn((code: number) => {
    calls.push(`exit ${code}`);
  });
  const log = jest.fn();
  return { calls, server, db, exit, log };
}

describe('graceful shutdown', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('stops taking requests, lets open ones finish, then closes the database and exits cleanly', async () => {
    const f = fakes();
    const shutdown = createShutdown({
      server: f.server,
      db: f.db,
      exit: f.exit,
      log: f.log,
      timeoutMs: 1000,
    });

    await shutdown('SIGTERM');

    expect(f.calls).toEqual(['close', 'disconnect', 'exit 0']);
    expect(f.log).toHaveBeenCalledWith(expect.stringContaining('SIGTERM'));
  });

  it('ignores a second signal while already shutting down', async () => {
    const f = fakes();
    const shutdown = createShutdown({
      server: f.server,
      db: f.db,
      exit: f.exit,
      log: f.log,
      timeoutMs: 1000,
    });

    await Promise.all([shutdown('SIGTERM'), shutdown('SIGINT')]);

    expect(f.server.close).toHaveBeenCalledTimes(1);
    expect(f.exit).toHaveBeenCalledTimes(1);
  });

  it('gives up and exits with an error if open requests do not finish in time', async () => {
    jest.useFakeTimers();
    const f = fakes({ closeNever: true });
    const shutdown = createShutdown({
      server: f.server,
      db: f.db,
      exit: f.exit,
      log: f.log,
      timeoutMs: 1000,
    });

    void shutdown('SIGTERM');
    await jest.advanceTimersByTimeAsync(999);
    expect(f.exit).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1);
    expect(f.exit).toHaveBeenCalledWith(1);
    expect(f.exit).toHaveBeenCalledTimes(1);
  });

  it('still closes the database and exits with an error if the server fails to close', async () => {
    const f = fakes({ closeError: new Error('not running') });
    const shutdown = createShutdown({
      server: f.server,
      db: f.db,
      exit: f.exit,
      log: f.log,
      timeoutMs: 1000,
    });

    await shutdown('SIGTERM');

    expect(f.calls).toEqual(['close', 'disconnect', 'exit 1']);
  });

  it('exits with an error if the database fails to disconnect', async () => {
    const f = fakes({ disconnectError: new Error('socket gone') });
    const shutdown = createShutdown({
      server: f.server,
      db: f.db,
      exit: f.exit,
      log: f.log,
      timeoutMs: 1000,
    });

    await shutdown('SIGTERM');

    expect(f.calls).toEqual(['close', 'disconnect', 'exit 1']);
  });
});
