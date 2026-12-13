import { LogResetNotifier } from '../../src/modules/auth/passwordReset.notifier';
import {
  BrevoEmailSender,
  EmailNotifier,
  EmailResetNotifier,
  notifiersFromConfig,
} from '../../src/modules/notifications/email';
import { LogNotifier } from '../../src/modules/notifications/notifier';

const config = { apiKey: 'xkeysib-secret', fromEmail: 'tickets@example.com', fromName: 'TicketHive' };
const okFetch = () => jest.fn().mockResolvedValue({ ok: true, status: 201, text: async () => '{}' });

describe('BrevoEmailSender', () => {
  it("sends a plain-text email through Brevo's API with the key in a header", async () => {
    const fetchFn = okFetch();
    const sender = new BrevoEmailSender(config, fetchFn);

    await sender.send({ to: { name: 'Ann', email: 'ann@example.com' }, subject: 'Hi', text: 'Hello there' });

    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ 'api-key': 'xkeysib-secret', 'content-type': 'application/json' });
    expect(JSON.parse(init.body)).toEqual({
      sender: { name: 'TicketHive', email: 'tickets@example.com' },
      to: [{ name: 'Ann', email: 'ann@example.com' }],
      subject: 'Hi',
      textContent: 'Hello there',
    });
  });

  it('fails with the status when Brevo refuses, without repeating the key', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValue({ ok: false, status: 401, text: async () => 'Key not found' });
    const sender = new BrevoEmailSender(config, fetchFn);

    const sending = sender.send({ to: { name: 'Ann', email: 'ann@example.com' }, subject: 'Hi', text: 'x' });

    await expect(sending).rejects.toThrow('Brevo refused the email (HTTP 401)');
    await expect(sending).rejects.not.toThrow('xkeysib-secret');
  });
});

describe('EmailResetNotifier', () => {
  it('emails the reset link and says it really delivers email', async () => {
    const send = jest.fn().mockResolvedValue(undefined);
    const notifier = new EmailResetNotifier({ send });

    await notifier.sendResetLink(
      { name: 'Ann', email: 'ann@example.com' },
      'https://site.test/reset-password?token=t',
    );

    expect(notifier.deliversEmail).toBe(true);
    const mail = send.mock.calls[0][0];
    expect(mail.to).toEqual({ name: 'Ann', email: 'ann@example.com' });
    expect(mail.subject).toBe('Reset your TicketHive password');
    expect(mail.text).toContain('https://site.test/reset-password?token=t');
    expect(mail.text).toContain('30 minutes');
  });
});

describe('EmailNotifier', () => {
  it('emails a notice as it is written', async () => {
    const send = jest.fn().mockResolvedValue(undefined);

    await new EmailNotifier({ send }).send({
      to: { name: 'Ann', email: 'ann@example.com' },
      subject: 'Seats are available',
      body: 'Book soon.',
    });

    expect(send).toHaveBeenCalledWith({
      to: { name: 'Ann', email: 'ann@example.com' },
      subject: 'Seats are available',
      text: 'Book soon.',
    });
  });
});

describe('notifiersFromConfig', () => {
  it('logs instead of emailing when no email service is configured', () => {
    const { resetNotifier, notifier } = notifiersFromConfig(undefined);
    expect(resetNotifier).toBeInstanceOf(LogResetNotifier);
    expect(notifier).toBeInstanceOf(LogNotifier);
  });

  it('offers no email sender to check when no email service is configured', () => {
    expect(notifiersFromConfig(undefined).emailSender).toBeUndefined();
  });

  it('offers the Brevo sender so admins can check delivery', () => {
    expect(notifiersFromConfig(config, okFetch()).emailSender).toBeInstanceOf(BrevoEmailSender);
  });

  it('emails when Brevo is configured', () => {
    const { resetNotifier, notifier } = notifiersFromConfig(config, okFetch());
    expect(resetNotifier).toBeInstanceOf(EmailResetNotifier);
    expect(resetNotifier.deliversEmail).toBe(true);
    expect(notifier).toBeInstanceOf(EmailNotifier);
  });
});
