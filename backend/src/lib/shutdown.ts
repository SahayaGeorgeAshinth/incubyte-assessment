export interface ClosableServer {
  close(done: (err?: Error) => void): unknown;
}

export interface DisconnectableDb {
  $disconnect(): Promise<void>;
}

export interface ShutdownOptions {
  server: ClosableServer;
  db: DisconnectableDb;
  /** How long open requests may take to finish before the process gives up. */
  timeoutMs: number;
  exit: (code: number) => void;
  log: (message: string) => void;
}

/**
 * Builds a signal handler for SIGTERM/SIGINT. Render sends SIGTERM to the old
 * instance on every deploy: stop accepting connections, let requests in
 * flight finish, close the database pool, then exit. A second signal is
 * ignored; if requests hang past the timeout the process exits with code 1.
 */
export function createShutdown({ server, db, timeoutMs, exit, log }: ShutdownOptions) {
  let running: Promise<void> | undefined;

  return (signal: string): Promise<void> => {
    if (running) return running;
    log(`${signal} received: finishing open requests, then shutting down`);

    let exited = false;
    const finish = (code: number) => {
      if (exited) return;
      exited = true;
      clearTimeout(timer);
      exit(code);
    };
    const timer = setTimeout(() => {
      log(`Open requests did not finish within ${timeoutMs} ms, forcing exit`);
      finish(1);
    }, timeoutMs);

    running = (async () => {
      let code = 0;
      await new Promise<void>((resolve) => {
        server.close((err) => {
          if (err) {
            log(`Server did not close cleanly: ${err.message}`);
            code = 1;
          }
          resolve();
        });
      });
      try {
        await db.$disconnect();
      } catch (err) {
        log(`Database did not disconnect cleanly: ${(err as Error).message}`);
        code = 1;
      }
      finish(code);
    })();
    return running;
  };
}
