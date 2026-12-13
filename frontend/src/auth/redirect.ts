/** Only allow same-app relative redirects, to avoid open redirects via ?from=. */
export function safeRedirect(from: unknown): string {
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//') || from.startsWith('/\\')) return '/'
  if (from.startsWith('/login') || from.startsWith('/register')) return '/'
  return from
}
