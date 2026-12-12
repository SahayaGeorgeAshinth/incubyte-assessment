import { execSync } from 'child_process';
import { config } from 'dotenv';
import path from 'path';

/** Applies all migrations to the test database once before the suite runs. */
export default function globalSetup(): void {
  config({ path: path.resolve(__dirname, '../../.env.test'), override: true, quiet: true });
  execSync('npx prisma migrate deploy', { stdio: 'ignore', env: process.env });
}
