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

  it('parses PROTECTED_ACCOUNTS as a lower-cased email list, empty by default', () => {
    delete process.env.PROTECTED_ACCOUNTS;
    expect(env.protectedAccounts).toEqual([]);

    process.env.PROTECTED_ACCOUNTS = ' Admin@Example.com ,reviewer@example.com,';
    expect(env.protectedAccounts).toEqual(['admin@example.com', 'reviewer@example.com']);
  });
  it('has no email service unless BREVO_API_KEY and EMAIL_FROM are both set', () => {
    delete process.env.BREVO_API_KEY;
    delete process.env.EMAIL_FROM;
    expect(env.email).toBeUndefined();

    process.env.BREVO_API_KEY = 'xkeysib-test';
    process.env.EMAIL_FROM = ' tickets@example.com ';
    expect(env.email).toEqual({
      apiKey: 'xkeysib-test',
      fromEmail: 'tickets@example.com',
      fromName: 'TicketHive',
    });

    process.env.EMAIL_FROM_NAME = 'Hive Tickets';
    expect(env.email?.fromName).toBe('Hive Tickets');
  });

  it('refuses to start with only half of the email settings', () => {
    process.env.BREVO_API_KEY = 'xkeysib-test';
    delete process.env.EMAIL_FROM;
    expect(() => env.email).toThrow('BREVO_API_KEY and EMAIL_FROM must be set together');

    delete process.env.BREVO_API_KEY;
    process.env.EMAIL_FROM = 'tickets@example.com';
    expect(() => env.email).toThrow('BREVO_API_KEY and EMAIL_FROM must be set together');
  });
});
