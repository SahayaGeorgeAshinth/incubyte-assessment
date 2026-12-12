import { env } from '../../src/config/env';

describe('env', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  it('refuses to start without a JWT secret', () => {
    delete process.env.JWT_SECRET;
    expect(() => env.jwtSecret).toThrow('Missing required environment variable JWT_SECRET');
  });

  it('refuses a JWT secret shorter than 32 characters', () => {
    process.env.JWT_SECRET = 'too-short';
    expect(() => env.jwtSecret).toThrow('at least 32 characters');
  });

  it('parses a comma-separated list of CORS origins', () => {
    process.env.CORS_ORIGIN = 'http://a.test, https://b.test ,';
    expect(env.corsOrigins).toEqual(['http://a.test', 'https://b.test']);
  });

  it('defaults the port to 4000', () => {
    delete process.env.PORT;
    expect(env.port).toBe(4000);
  });
});
