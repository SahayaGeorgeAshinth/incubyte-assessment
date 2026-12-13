import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../../src/app';
import { resetDb, testDb } from '../helpers/db';
import { bearer, registerUser } from '../helpers/auth';

const app = createApp();
const validUser = { name: 'Ada Lovelace', email: 'ada@example.com', password: 'Password123' };

beforeEach(resetDb);
afterAll(() => testDb.$disconnect());

describe('POST /api/auth/register', () => {
  it('creates a USER account and returns a token without exposing the password hash', async () => {
    const res = await request(app).post('/api/auth/register').send(validUser);

    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toEqual({
      id: expect.any(String),
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      role: 'USER',
    });
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
  });

  it('stores a bcrypt hash, never the plain password', async () => {
    await request(app).post('/api/auth/register').send(validUser);

    const stored = await testDb.user.findUniqueOrThrow({ where: { email: 'ada@example.com' } });
    expect(stored.passwordHash).not.toBe(validUser.password);
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$/);
  });

  it('normalises the email to lower case and trims whitespace', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...validUser, name: '  Ada  ', email: '  ADA@Example.COM ' });

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('ada@example.com');
    expect(res.body.user.name).toBe('Ada');
  });

  it('rejects a duplicate email regardless of case with 409', async () => {
    await request(app).post('/api/auth/register').send(validUser);

    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...validUser, email: 'ADA@example.com' });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('An account with this email already exists');
  });

  it('ignores a client-supplied role so nobody can self-register as ADMIN', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...validUser, role: 'ADMIN' });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('USER');
  });

  it.each([
    ['missing name', { email: 'a@b.co', password: 'Password123' }, 'name'],
    ['blank name', { name: '   ', email: 'a@b.co', password: 'Password123' }, 'name'],
    ['name over 100 chars', { name: 'x'.repeat(101), email: 'a@b.co', password: 'Password123' }, 'name'],
    ['missing email', { name: 'A', password: 'Password123' }, 'email'],
    ['invalid email', { name: 'A', email: 'not-an-email', password: 'Password123' }, 'email'],
    ['missing password', { name: 'A', email: 'a@b.co' }, 'password'],
    ['short password', { name: 'A', email: 'a@b.co', password: 'Pass1' }, 'password'],
    ['password without a digit', { name: 'A', email: 'a@b.co', password: 'Passwordonly' }, 'password'],
    ['password without a letter', { name: 'A', email: 'a@b.co', password: '1234567890' }, 'password'],
    ['password over 72 chars', { name: 'A', email: 'a@b.co', password: 'a1'.repeat(37) }, 'password'],
    // 42 characters but 82 bytes: bcrypt would ignore everything past byte 72.
    ['password over 72 bytes', { name: 'A', email: 'a@b.co', password: 'a1' + 'é'.repeat(40) }, 'password'],
    ['non-string password', { name: 'A', email: 'a@b.co', password: 12345678 }, 'password'],
  ])('rejects %s with 400 and points at the field', async (_label, body, field) => {
    const res = await request(app).post('/api/auth/register').send(body);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
    expect(res.body.details).toEqual(expect.arrayContaining([expect.objectContaining({ path: field })]));
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(async () => {
    await request(app).post('/api/auth/register').send(validUser);
  });

  it('returns a token and the user for valid credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: validUser.email, password: validUser.password });

    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ email: 'ada@example.com', role: 'USER' });
  });

  it('accepts the email in any case', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ADA@EXAMPLE.com', password: validUser.password });

    expect(res.status).toBe(200);
  });

  it('rejects a wrong password with a generic 401', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: validUser.email, password: 'WrongPass999' });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid email or password');
  });

  it('rejects an unknown email with the same generic 401 (no account enumeration)', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: validUser.password });

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid email or password');
  });

  it('rejects a missing password with 400', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: validUser.email });

    expect(res.status).toBe(400);
    expect(res.body.details).toEqual(expect.arrayContaining([expect.objectContaining({ path: 'password' })]));
  });
});

describe('GET /api/auth/me (authentication middleware)', () => {
  it('returns the current user for a valid token', async () => {
    const user = await registerUser(app);

    const res = await request(app)
      .get('/api/auth/me')
      .set(...bearer(user.token));

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ id: user.id, email: user.email, role: 'USER' });
  });

  it('rejects a request without a token', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Authentication required');
  });

  it.each([
    ['a non-bearer scheme', 'Basic abc'],
    ['an empty bearer token', 'Bearer '],
    ['a garbage token', 'Bearer not.a.jwt'],
  ])('rejects %s', async (_label, header) => {
    const res = await request(app).get('/api/auth/me').set('Authorization', header);

    expect(res.status).toBe(401);
  });

  it('rejects a token signed with a different secret', async () => {
    const user = await registerUser(app);
    const forged = jwt.sign({ sub: user.id, role: 'ADMIN' }, 'some-other-secret-some-other-secret!!');

    const res = await request(app)
      .get('/api/auth/me')
      .set(...bearer(forged));

    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Invalid or expired token');
  });

  it('rejects an expired token', async () => {
    const user = await registerUser(app);
    const expired = jwt.sign({ sub: user.id }, process.env.JWT_SECRET as string, { expiresIn: -10 });

    const res = await request(app)
      .get('/api/auth/me')
      .set(...bearer(expired));

    expect(res.status).toBe(401);
  });

  it('rejects an unsigned (alg "none") token', async () => {
    const user = await registerUser(app);
    const unsigned = jwt.sign({ sub: user.id }, '', { algorithm: 'none' });

    const res = await request(app)
      .get('/api/auth/me')
      .set(...bearer(unsigned));

    expect(res.status).toBe(401);
  });

  it('rejects a valid token whose user no longer exists', async () => {
    const user = await registerUser(app);
    await testDb.user.delete({ where: { id: user.id } });

    const res = await request(app)
      .get('/api/auth/me')
      .set(...bearer(user.token));

    expect(res.status).toBe(401);
  });
});
