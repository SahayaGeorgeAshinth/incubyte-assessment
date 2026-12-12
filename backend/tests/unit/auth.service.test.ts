import { PrismaClient } from '@prisma/client';
import { AuthService } from '../../src/modules/auth/auth.service';
import { PasswordHasher } from '../../src/modules/auth/password';
import { TokenService } from '../../src/modules/auth/token.service';

describe('AuthService.login', () => {
  it('still runs a password comparison for unknown emails, so response time does not reveal which emails exist', async () => {
    const db = { user: { findUnique: jest.fn().mockResolvedValue(null) } } as unknown as PrismaClient;
    const hasher: PasswordHasher = { hash: jest.fn(), verify: jest.fn().mockResolvedValue(false) };
    const service = new AuthService(db, hasher, new TokenService());

    await expect(service.login({ email: 'ghost@example.com', password: 'whatever1' })).rejects.toThrow(
      'Invalid email or password',
    );
    expect(hasher.verify).toHaveBeenCalledTimes(1);
  });
});
