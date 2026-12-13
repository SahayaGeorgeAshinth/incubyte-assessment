type Cell = string | number;

/** Spreadsheet apps run text that starts with these as a formula (CSV injection). */
const FORMULA_START = /^[=+\-@\t\r]/;

function formatCell(cell: Cell): string {
  if (typeof cell === 'number') return String(cell);
  const safe = FORMULA_START.test(cell) ? `'${cell}` : cell;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Serialises rows as RFC 4180 CSV (CRLF line endings), neutralising formula-like text. */
export function toCsv(header: string[], rows: Cell[][]): string {
  return [header, ...rows].map((row) => row.map(formatCell).join(',') + '\r\n').join('');
}
