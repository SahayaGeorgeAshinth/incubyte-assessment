import { formatNoticeDate } from '../../src/modules/notifications/noticeDate';

describe('formatNoticeDate', () => {
  it('reads like a date a person would write, in UTC', () => {
    expect(formatNoticeDate(new Date('2026-12-13T13:16:20.288Z'))).toBe('13 Dec 2026, 13:16 UTC');
  });

  it('uses a 24-hour clock with leading zeros', () => {
    expect(formatNoticeDate(new Date('2027-01-05T00:05:00Z'))).toBe('5 Jan 2027, 00:05 UTC');
  });

  it('does not depend on the server time zone', () => {
    const original = process.env.TZ;
    process.env.TZ = 'Asia/Kolkata';
    try {
      expect(formatNoticeDate(new Date('2026-12-13T20:30:00Z'))).toBe('13 Dec 2026, 20:30 UTC');
    } finally {
      process.env.TZ = original;
    }
  });
});
