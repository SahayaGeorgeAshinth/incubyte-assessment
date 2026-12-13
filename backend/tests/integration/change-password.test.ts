import request from 'supertest';
import { createApp } from '../../src/app';
import { resetDb, testDb } from '../helpers/db';
import { bearer, registerUser, TestUser } from '../helpers/auth';

const app = createApp();
let alice: TestUser;

beforeEach(async () => {
  await resetDb();
  alice = await registerUser(app, { email: 'alice@example.com', password: 'OldPassword1' });
});
afterAll(() => testDb.$disconnect());

const change = (token: string, body: object) =>
  request(app)
    .post('/api/auth/change-password')
    .set(...bearer(token))
    .send(body);
const login = (password: string) =>
  request(app).post('/api/auth/login').send({ email: 'alice@example.com', password });
const me = (token: string) =>
  request(app)
    .get('/api/auth/me')
    .set(...bearer(token));

describe('POST /api/auth/change-password', () => {
  it('changes the password and returns a fresh token for the current session', async () => {
    const res = await change(alice.token, { currentPassword: 'OldPassword1', newPassword: 'NewPassword2' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ token: expect.any(String), user: expect.objectContaining({ id: alice.id }) });
    expect((await me(res.body.token)).status).toBe(200);
    expect((await login('NewPassword2')).status).toBe(200);
    expect((await login('OldPassword1')).status).toBe(401);
  });

  it('signs out other sessions that used the old password', async () => {
    const otherDevice = (await login('OldPassword1')).body.token;

    await change(alice.token, { currentPassword: 'OldPassword1', newPassword: 'NewPassword2' });

    expect((await me(otherDevice)).status).toBe(401);
    expect((await me(alice.token)).status).toBe(401);
  });

  it('rejects a wrong current password with 400 and changes nothing', async () => {
    const res = await change(alice.token, { currentPassword: 'WrongPassword9', newPassword: 'NewPassword2' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Current password is incorrect');
    expect((await login('OldPassword1')).status).toBe(200);
    expect((await me(alice.token)).status).toBe(200);
  });

  it('rejects a new password equal to the current one', async () => {
    const res = await change(alice.token, { currentPassword: 'OldPassword1', newPassword: 'OldPassword1' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('New password must be different from the current one');
  });

  it('applies the registration password rules to the new password', async () => {
    const res = await change(alice.token, { currentPassword: 'OldPassword1', newPassword: 'lettersonly' });

    expect(res.status).toBe(400);
    expect(res.body.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'newPassword' })]),
    );
  });

  it('requires a signed-in user', async () => {
    const res = await request(app)
      .post('/api/auth/change-password')
      .send({ currentPassword: 'OldPassword1', newPassword: 'NewPassword2' });

    expect(res.status).toBe(401);
  });
});

describe('POST /api/auth/change-password for protected demo accounts', () => {
  const original = process.env.PROTECTED_ACCOUNTS;
  afterEach(() => {
    if (original === undefined) delete process.env.PROTECTED_ACCOUNTS;
    else process.env.PROTECTED_ACCOUNTS = original;
  });

  it('refuses with 403 for an account listed in PROTECTED_ACCOUNTS and keeps the old password', async () => {
    process.env.PROTECTED_ACCOUNTS = ' reviewer@example.com , ALICE@example.com ';

    const res = await change(alice.token, { currentPassword: 'OldPassword1', newPassword: 'NewPassword2' });

    expect(res.status).toBe(403);
    expect(res.body.error).toBe("This demo account's password can't be changed");
    expect((await login('OldPassword1')).status).toBe(200);
    expect((await me(alice.token)).status).toBe(200);
  });

  it('still lets accounts that are not listed change their password', async () => {
    process.env.PROTECTED_ACCOUNTS = 'reviewer@example.com';

    const res = await change(alice.token, { currentPassword: 'OldPassword1', newPassword: 'NewPassword2' });

    expect(res.status).toBe(200);
  });
});
