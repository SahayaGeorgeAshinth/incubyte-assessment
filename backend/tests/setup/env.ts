import { config } from 'dotenv';
import path from 'path';

// Tests always run against the dedicated test database.
config({ path: path.resolve(__dirname, '../../.env.test'), override: true, quiet: true });
