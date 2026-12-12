import request from 'supertest';
import { Express } from 'express';
import bcrypt from 'bcryptjs';
import { testDb } from './db';

export interface TestUser {
  id: string;
  email: string;
  token: string;
}

let counter = 0;

/** Registers a regular user through the public API and returns their token. */
export async function registerUser(
  app: Express,
  overrides: Partial<{ name: string; email: string; password: string }> = {},
): Promise<TestUser> {
  counter += 1;
  const body = {
    name: overrides.name ?? `User ${counter}`,
    email: overrides.email ?? `user${counter}@example.com`,
    password: overrides.password ?? 'Password123',
  };
  const res = await request(app).post('/api/auth/register').send(body);
  if (res.status !== 201) {
    throw new Error(`registerUser failed: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return { id: res.body.user.id, email: res.body.user.email, token: res.body.token };
}

/** Creates an admin directly in the database (admins cannot self-register) and logs in. */
export async function createAdmin(app: Express): Promise<TestUser> {
  counter += 1;
  const email = `admin${counter}@example.com`;
  const password = 'AdminPass123';
  await testDb.user.create({
    data: { name: 'Admin', email, passwordHash: await bcrypt.hash(password, 4), role: 'ADMIN' },
  });
  const res = await request(app).post('/api/auth/login').send({ email, password });
  return { id: res.body.user.id, email, token: res.body.token };
}

export const bearer = (token: string): [string, string] => ['Authorization', `Bearer ${token}`];
