/** A message to one person, e.g. "your event was cancelled" or "seats are free again". */
export interface Notice {
  to: { name: string; email: string };
  subject: string;
  body: string;
}

/** Delivers notices to people. Swap in an email provider by implementing this interface. */
export interface Notifier {
  send(notice: Notice): Promise<void>;
}

/** Stand-in used until an email service is connected: writes each notice to the server log. */
export class LogNotifier implements Notifier {
  constructor(private readonly log: (message: string) => void = console.info) {}

  async send(notice: Notice): Promise<void> {
    this.log(`[notice] To ${notice.to.email}: ${notice.subject}. ${notice.body}`);
  }
}

/** Sends every notice; one failed delivery is logged and never stops the others or the request. */
export async function sendAll(notifier: Notifier, notices: Notice[]): Promise<void> {
  await Promise.all(
    notices.map((notice) =>
      notifier.send(notice).catch((err) => console.error('[notice] delivery failed', err)),
    ),
  );
}
