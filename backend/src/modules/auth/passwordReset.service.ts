import { createHash, randomBytes } from 'crypto';
import { PrismaClient } from '@prisma/client';
import { BadRequestError } from '../../errors/HttpError';
import { PasswordHasher } from './password';
import { PasswordResetNotifier } from './passwordReset.notifier';

/** How long a reset link stays valid. Short, because the link alone grants access. */
export const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/**
 * Forgot-password flow. Links carry a random 256-bit secret; only its SHA-256 is
 * stored, so a database leak does not expose usable links. Links are single use,
 * expire quickly, and a successful reset signs out every session of the account.
 */
export class PasswordResetService {
  constructor(
    private readonly db: PrismaClient,
    private readonly hasher: PasswordHasher,
    private readonly notifier: PasswordResetNotifier,
    private readonly appUrl: string,
  ) {}

  /** Whether reset links really reach the inbox, or only the server log. */
  get deliversEmail(): boolean {
    return this.notifier.deliversEmail;
  }

  /** Always resolves the same way, whether or not the email has an account. */
  async requestReset(email: string): Promise<void> {
    const user = await this.db.user.findUnique({ where: { email } });
    if (!user) return;

    const token = randomBytes(32).toString('base64url');
    await this.db.$transaction([
      // A new request supersedes any earlier, unused links.
      this.db.passwordResetToken.deleteMany({ where: { userId: user.id } }),
      this.db.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
        },
      }),
    ]);
    const link = `${this.appUrl.replace(/\/+$/, '')}/reset-password?token=${token}`;
    // Not awaited: delivery time must not reveal that the account exists.
    this.notifier
      .sendResetLink(user, link)
      .catch((err) => console.error('[password-reset] delivery failed', err));
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const passwordHash = await this.hasher.hash(newPassword);
    await this.db.$transaction(async (tx) => {
      const now = new Date();
      const record = await tx.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) } });
      // Conditional claim: of several simultaneous uses of one link, exactly one wins.
      const claimed = await tx.passwordResetToken.updateMany({
        where: { tokenHash: hashToken(token), usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (!record || claimed.count === 0) {
        throw new BadRequestError('This reset link is invalid or has expired');
      }
      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash, tokenVersion: { increment: 1 } },
      });
      await tx.passwordResetToken.deleteMany({ where: { userId: record.userId, id: { not: record.id } } });
    });
  }
}
