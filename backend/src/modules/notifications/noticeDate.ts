const FORMAT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
});

/**
 * A date for notices people read, such as "13 Dec 2026, 13:16 UTC". The server does
 * not know the reader's time zone, so it says UTC rather than guess.
 */
export const formatNoticeDate = (date: Date): string => `${FORMAT.format(date)} UTC`;
