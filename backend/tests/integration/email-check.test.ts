import request from 'supertest';
import { createApp } from '../../src/app';
import { Email, EmailSender } from '../../src/modules/notifications/email';
import { resetDb, testDb } from '../helpers/db';
import { bearer, createAdmin, registerUser, TestUser } from '../helpers/auth';

class FakeSender implements EmailSender {
  sent: Email[] = [];
  failWith?: Error;
  async send(email: Email): Promise<void> {
    if (this.failWith) throw this.failWith;
    this.sent.push(email);
  }
}

let sender: FakeSender;
let admin: TestUser;
let alice: TestUser;
let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  await resetDb();
  sender = new FakeSender();
  app = createApp({ emailSender: sender });
  admin = await createAdmin(app);
  alice = await registerUser(app);
});
afterAll(() => testDb.$disconnect());

const check = (user: TestUser | undefined, body: object = {}, target = app) => {
  const req = request(target).post('/api/admin/email-check').send(body);
  return user ? req.set(...bearer(user.token)) : req;
};

describe('POST /api/admin/email-check', () => {
  it('requires authentication', async () => {
    expect((await check(undefined)).status).toBe(401);
  });

  it('is forbidden for regular users and sends nothing', async () => {
    const res = await check(alice);
    expect(res.status).toBe(403);
    expect(sender.sent).toHaveLength(0);
  });

  it("sends a test email to the admin's own address by default", async () => {
    const res = await check(admin);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ sent: true, to: admin.email });
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0].to.email).toBe(admin.email);
    expect(sender.sent[0].subject).toBe('TicketHive test email');
  });

  it('sends to another address when one is given', async () => {
    const res = await check(admin, { to: 'Inbox@Example.com ' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ sent: true, to: 'inbox@example.com' });
    expect(sender.sent[0].to.email).toBe('inbox@example.com');
  });

  it('rejects an address that is not an email', async () => {
    const res = await check(admin, { to: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(sender.sent).toHaveLength(0);
  });

  it("returns the email service's own reason when it refuses the email", async () => {
    sender.failWith = new Error(
      'Brevo refused the email (HTTP 401): {"code":"unauthorized","message":"Key not found"}',
    );

    const res = await check(admin);

    expect(res.status).toBe(502);
    expect(res.body.error).toBe(
      'Brevo refused the email (HTTP 401): {"code":"unauthorized","message":"Key not found"}',
    );
  });

  it('explains a timeout or network failure as a failed connection', async () => {
    sender.failWith = new TypeError('fetch failed');

    const res = await check(admin);

    expect(res.status).toBe(502);
    expect(res.body.error).toBe('Could not reach the email service: fetch failed');
  });

  it('says email is not set up when no email service is configured', async () => {
    const unconfigured = createApp({ emailSender: undefined });

    const res = await check(admin, {}, unconfigured);

    expect(res.status).toBe(503);
    expect(res.body.error).toBe(
      'Email is not set up on the server: BREVO_API_KEY and EMAIL_FROM are not set, so links only go to the server log',
    );
  });
});
