import request from 'supertest';
import { createApp } from '../../src/app';
import { LogResetNotifier, PasswordResetNotifier } from '../../src/modules/auth/passwordReset.notifier';
import { resetDb, testDb } from '../helpers/db';
import { bearer, createAdmin, registerUser, TestUser } from '../helpers/auth';

/** Captures reset links instead of sending email. */
class CapturingNotifier implements PasswordResetNotifier {
  readonly deliversEmail = true;
  sent: { email: string; link: string }[] = [];
  async sendResetLink(user: { email: string }, link: string): Promise<void> {
    this.sent.push({ email: user.email, link });
  }
  lastToken(): string {
    const link = this.sent.at(-1)?.link ?? '';
    return new URL(link).searchParams.get('token') ?? '';
  }
}

const GENERIC = 'If an account exists for that email, we have sent a password reset link to it.';
const NO_EMAIL =
  "Email isn't switched on for this site yet, so no reset link will arrive. Please contact the event team to get back in.";
const INVALID = 'This reset link is invalid or has expired';

let notifier: CapturingNotifier;
let app: ReturnType<typeof createApp>;
let alice: TestUser;

beforeEach(async () => {
  await resetDb();
  notifier = new CapturingNotifier();
  app = createApp({ resetNotifier: notifier, appUrl: 'https://tickets.example.com' });
  alice = await registerUser(app, { email: 'alice@example.com', password: 'OldPassword1' });
});
afterAll(() => testDb.$disconnect());

const forgot = (email: unknown) => request(app).post('/api/auth/forgot-password').send({ email });
const reset = (token: unknown, password: unknown) =>
  request(app).post('/api/auth/reset-password').send({ token, password });
const login = (email: string, password: string) =>
  request(app).post('/api/auth/login').send({ email, password });

describe('POST /api/auth/forgot-password', () => {
  it('says plainly that no email will arrive when email is not switched on', async () => {
    const logOnly = createApp({
      resetNotifier: new LogResetNotifier(() => undefined),
      appUrl: 'https://tickets.example.com',
    });
    await registerUser(logOnly, { email: 'bob@example.com', password: 'OldPassword1' });
    for (const email of ['bob@example.com', 'nobody@example.com']) {
      const res = await request(logOnly).post('/api/auth/forgot-password').send({ email });
      expect(res.status).toBe(202);
      expect(res.body).toEqual({ message: NO_EMAIL, emailDelivery: false });
    }
  });

  it('sends a single-use reset link for a known email and answers generically', async () => {
    const res = await forgot('Alice@Example.com ');

    expect(res.status).toBe(202);
    expect(res.body).toEqual({ message: GENERIC, emailDelivery: true });
    expect(notifier.sent).toHaveLength(1);
    expect(notifier.sent[0].email).toBe('alice@example.com');
    expect(notifier.sent[0].link).toMatch(
      /^https:\/\/tickets\.example\.com\/reset-password\?token=[A-Za-z0-9_-]{43}$/,
    );
  });

  it('gives the same answer for an unknown email and sends nothing, so accounts cannot be discovered', async () => {
    const res = await forgot('nobody@example.com');

    expect(res.status).toBe(202);
    expect(res.body).toEqual({ message: GENERIC, emailDelivery: true });
    expect(notifier.sent).toHaveLength(0);
  });

  it('stores only a hash of the token, never the token itself', async () => {
    await forgot('alice@example.com');

    const stored = await testDb.passwordResetToken.findMany();
    expect(stored).toHaveLength(1);
    expect(stored[0].tokenHash).not.toBe(notifier.lastToken());
    expect(stored[0].tokenHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('rejects an invalid email with 400', async () => {
    const res = await forgot('not-an-email');

    expect(res.status).toBe(400);
  });
});

describe('POST /api/auth/reset-password', () => {
  it('sets the new password, so the old one stops working', async () => {
    await forgot('alice@example.com');

    const res = await reset(notifier.lastToken(), 'NewPassword2');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'Your password has been reset. You can now log in.' });
    expect((await login('alice@example.com', 'NewPassword2')).status).toBe(200);
    expect((await login('alice@example.com', 'OldPassword1')).status).toBe(401);
  });

  it('signs out every existing session of the account', async () => {
    await forgot('alice@example.com');
    await reset(notifier.lastToken(), 'NewPassword2');

    const res = await request(app)
      .get('/api/auth/me')
      .set(...bearer(alice.token));

    expect(res.status).toBe(401);
  });

  it('works only once', async () => {
    await forgot('alice@example.com');
    const token = notifier.lastToken();
    await reset(token, 'NewPassword2');

    const again = await reset(token, 'ThirdPassword3');

    expect(again.status).toBe(400);
    expect(again.body.error).toBe(INVALID);
    expect((await login('alice@example.com', 'NewPassword2')).status).toBe(200);
  });

  it('lets exactly one of several simultaneous uses of the same link succeed', async () => {
    await forgot('alice@example.com');
    const token = notifier.lastToken();

    const results = await Promise.all(['Racer1pass', 'Racer2pass', 'Racer3pass'].map((p) => reset(token, p)));

    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 400)).toHaveLength(2);
  });

  it('rejects an expired link', async () => {
    await forgot('alice@example.com');
    await testDb.passwordResetToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

    const res = await reset(notifier.lastToken(), 'NewPassword2');

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(INVALID);
  });

  it('invalidates older links when a new one is requested', async () => {
    await forgot('alice@example.com');
    const older = notifier.lastToken();
    await forgot('alice@example.com');

    expect((await reset(older, 'NewPassword2')).status).toBe(400);
    expect((await reset(notifier.lastToken(), 'NewPassword2')).status).toBe(200);
  });

  it('rejects a made-up token', async () => {
    const res = await reset('x'.repeat(43), 'NewPassword2');

    expect(res.status).toBe(400);
    expect(res.body.error).toBe(INVALID);
  });

  it('applies the same password rules as registration and keeps the link usable', async () => {
    await forgot('alice@example.com');

    const weak = await reset(notifier.lastToken(), 'short');
    const ok = await reset(notifier.lastToken(), 'NewPassword2');

    expect(weak.status).toBe(400);
    expect(weak.body.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'password' })]),
    );
    expect(ok.status).toBe(200);
  });

  it('cannot be used to take over a different account', async () => {
    const admin = await createAdmin(app);
    await forgot('alice@example.com');
    await reset(notifier.lastToken(), 'NewPassword2');

    const me = await request(app)
      .get('/api/auth/me')
      .set(...bearer(admin.token));

    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(admin.email);
  });
});

describe('reset link delivery', () => {
  it('still answers 202 when delivery fails, and logs the failure without the link', async () => {
    const errors: unknown[][] = [];
    const spy = jest.spyOn(console, 'error').mockImplementation((...args) => void errors.push(args));
    const failing: PasswordResetNotifier = {
      deliversEmail: true,
      sendResetLink: () => Promise.reject(new Error('SMTP down')),
    };
    const brokenApp = createApp({ resetNotifier: failing, appUrl: 'https://tickets.example.com' });

    const res = await request(brokenApp)
      .post('/api/auth/forgot-password')
      .send({ email: 'alice@example.com' });
    await new Promise((resolve) => setImmediate(resolve));
    spy.mockRestore();

    expect(res.status).toBe(202);
    expect(errors).toHaveLength(1);
    expect(String(errors[0][0])).toBe('[password-reset] delivery failed');
  });

  it('the default notifier writes the link to the server log', async () => {
    const lines: string[] = [];
    await new LogResetNotifier((line) => lines.push(line)).sendResetLink(
      { email: 'alice@example.com' },
      'https://tickets.example.com/reset-password?token=abc',
    );
    expect(lines).toEqual([
      '[password-reset] Reset link for alice@example.com: https://tickets.example.com/reset-password?token=abc',
    ]);
  });
});
