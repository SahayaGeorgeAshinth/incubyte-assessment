import jwt, { SignOptions } from 'jsonwebtoken';
import { Role } from '@prisma/client';
import { env } from '../../config/env';
import { UnauthorizedError } from '../../errors/HttpError';

export interface TokenPayload {
  sub: string;
  role: Role;
  /** The user's token version when issued; a password change bumps it and revokes older tokens. */
  ver: number;
}

/** Issues and verifies JWT access tokens. Only HS256 is accepted on verification. */
export class TokenService {
  sign(payload: TokenPayload): string {
    return jwt.sign({ role: payload.role, ver: payload.ver }, env.jwtSecret, {
      subject: payload.sub,
      algorithm: 'HS256',
      expiresIn: env.jwtExpiresIn as SignOptions['expiresIn'],
    });
  }

  verify(token: string): TokenPayload {
    try {
      const decoded = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
      if (typeof decoded === 'string' || typeof decoded.sub !== 'string') {
        throw new Error('Unexpected token shape');
      }
      return {
        sub: decoded.sub,
        role: decoded.role as Role,
        ver: typeof decoded.ver === 'number' ? decoded.ver : 0,
      };
    } catch {
      throw new UnauthorizedError('Invalid or expired token');
    }
  }
}
