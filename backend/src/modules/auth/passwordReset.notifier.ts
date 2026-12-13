/** Delivers password reset links. Swap in an email provider by implementing this interface. */
export interface PasswordResetNotifier {
  sendResetLink(user: { name: string; email: string }, link: string): Promise<void>;
}

/**
 * Stand-in used until an email service is connected: writes the link to the
 * server log, where an operator (or a developer running locally) can pick it up.
 */
export class LogResetNotifier implements PasswordResetNotifier {
  constructor(private readonly log: (message: string) => void = console.info) {}

  async sendResetLink(user: { email: string }, link: string): Promise<void> {
    this.log(`[password-reset] Reset link for ${user.email}: ${link}`);
  }
}
