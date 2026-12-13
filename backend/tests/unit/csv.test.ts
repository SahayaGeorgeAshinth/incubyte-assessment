import { toCsv } from '../../src/utils/csv';

describe('toCsv', () => {
  it('writes a header row and one CRLF-terminated row per record', () => {
    expect(
      toCsv(
        ['name', 'tickets'],
        [
          ['Alice', 2],
          ['Bob', 1],
        ],
      ),
    ).toBe('name,tickets\r\nAlice,2\r\nBob,1\r\n');
  });

  it('quotes fields containing commas, quotes or line breaks, doubling inner quotes', () => {
    expect(toCsv(['v'], [['a,b'], ['say "hi"'], ['two\nlines']])).toBe(
      'v\r\n"a,b"\r\n"say ""hi"""\r\n"two\nlines"\r\n',
    );
  });

  it.each(['=SUM(A1)', '+1', '-1', '@cmd', '\tx', '\rx'])(
    'neutralises %j so spreadsheets do not run it as a formula',
    (value) => {
      const [, row] = toCsv(['v'], [[value]]).split('\r\n');
      expect(row.replace(/^"|"$/g, '').startsWith("'")).toBe(true);
    },
  );

  it('leaves ordinary negative numbers alone when they are numbers, not text', () => {
    expect(toCsv(['n'], [[-5]])).toBe('n\r\n-5\r\n');
  });
});
