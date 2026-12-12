import { PrismaClient } from '@prisma/client';

/** A Prisma client the tests use to arrange data and assert on persisted state. */
export const testDb = new PrismaClient();

/** Empties every table so each test starts from a clean, known state. */
export async function resetDb(): Promise<void> {
  const tables = await testDb.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const names = tables.map((t) => `"public"."${t.tablename}"`).join(', ');
  await testDb.$executeRawUnsafe(`TRUNCATE TABLE ${names} RESTART IDENTITY CASCADE`);
}
