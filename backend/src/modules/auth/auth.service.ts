import { Prisma, PrismaClient, User } from '@prisma/client';
import { ConflictError, UnauthorizedError } from '../../errors/HttpError';
import { LoginInput, RegisterInput } from './auth.schemas';
import { PasswordHasher } from './password';
import { TokenService } from './token.service';

/** The user shape that is safe to send to clients. */
export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: User['role'];
}

export interface AuthResult {
  token: string;
  user: PublicUser;
}

export const toPublicUser = ({ id, name, email, role }: User): PublicUser => ({ id, name, email, role });

export class AuthService {
  /** Hash compared against when the email is unknown, so both paths cost the same. */
  private dummyHash?: Promise<string>;

  constructor(
    private readonly db: PrismaClient,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  /** Registers a new USER. Role is never taken from input to prevent privilege escalation. */
  async register(input: RegisterInput): Promise<AuthResult> {
    const passwordHash = await this.hasher.hash(input.password);
    try {
      const user = await this.db.user.create({
        data: { name: input.name, email: input.email, passwordHash, role: 'USER' },
      });
      return this.issue(user);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictError('An account with this email already exists');
      }
      throw err;
    }
  }

  /** Same error for unknown email and wrong password, so accounts cannot be enumerated. */
  async login(input: LoginInput): Promise<AuthResult> {
    const user = await this.db.user.findUnique({ where: { email: input.email } });
    const hash = user?.passwordHash ?? (await this.getDummyHash());
    const valid = await this.hasher.verify(input.password, hash);
    if (!user || !valid) {
      throw new UnauthorizedError('Invalid email or password');
    }
    return this.issue(user);
  }

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= this.hasher.hash('timing-equaliser-not-a-real-password');
    return this.dummyHash;
  }

  private issue(user: User): AuthResult {
    return {
      token: this.tokens.sign({ sub: user.id, role: user.role, ver: user.tokenVersion }),
      user: toPublicUser(user),
    };
  }
}
