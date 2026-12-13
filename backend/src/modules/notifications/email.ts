import { LogResetNotifier, PasswordResetNotifier } from '../auth/passwordReset.notifier';
import { LogNotifier, Notice, Notifier } from './notifier';

/** Settings for sending email through Brevo (free plan: 300 emails a day). */
export interface EmailConfig {
  apiKey: string;
  /** A sender address verified in Brevo. */
  fromEmail: string;
  fromName: string;
}

export interface Email {
  to: { name: string; email: string };
  subject: string;
  text: string;
}

export interface EmailSender {
  send(email: Email): Promise<void>;
}

type FetchFn = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal },
) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

/** Sends plain-text email with Brevo's transactional email API. */
export class BrevoEmailSender implements EmailSender {
  constructor(
    private readonly config: EmailConfig,
    private readonly fetchFn: FetchFn = (url, init) => fetch(url, init),
  ) {}

  async send(email: Email): Promise<void> {
    const res = await this.fetchFn(BREVO_URL, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': this.config.apiKey,
      },
      body: JSON.stringify({
        sender: { name: this.config.fromName, email: this.config.fromEmail },
        to: [{ name: email.to.name, email: email.to.email }],
        subject: email.subject,
        textContent: email.text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      // Brevo's answer explains the refusal (e.g. an unverified sender); the key is never in it.
      const detail = (await res.text().catch(() => '')).slice(0, 300);
      throw new Error(`Brevo refused the email (HTTP ${res.status}): ${detail}`);
    }
  }
}

/** Emails password reset links. */
export class EmailResetNotifier implements PasswordResetNotifier {
  readonly deliversEmail = true;

  constructor(private readonly sender: EmailSender) {}

  async sendResetLink(user: { name: string; email: string }, link: string): Promise<void> {
    await this.sender.send({
      to: { name: user.name, email: user.email },
      subject: 'Reset your TicketHive password',
      text:
        `Hi ${user.name},\n\n` +
        `Someone asked to reset the password for your TicketHive account. To choose a new one, open this link ` +
        `within 30 minutes:\n\n${link}\n\n` +
        "If you didn't ask for this, you can ignore this email and your password stays the same.\n\nTicketHive",
    });
  }
}

/** Emails notices such as cancelled events and freed seats. */
export class EmailNotifier implements Notifier {
  constructor(private readonly sender: EmailSender) {}

  async send(notice: Notice): Promise<void> {
    await this.sender.send({ to: notice.to, subject: notice.subject, text: notice.body });
  }
}

/** Real email when an email service is configured, otherwise the server log. */
export function notifiersFromConfig(
  config: EmailConfig | undefined,
  fetchFn?: FetchFn,
): { resetNotifier: PasswordResetNotifier; notifier: Notifier; emailSender?: EmailSender } {
  if (!config) {
    return { resetNotifier: new LogResetNotifier(), notifier: new LogNotifier(), emailSender: undefined };
  }
  const sender = new BrevoEmailSender(config, fetchFn);
  return {
    resetNotifier: new EmailResetNotifier(sender),
    notifier: new EmailNotifier(sender),
    emailSender: sender,
  };
}
