// Renders Istanbul json-summary files as a Markdown table for the GitHub job summary.
// Usage: node scripts/coverage-summary.mjs <label>=<path/to/coverage-summary.json> ...
import { readFileSync } from 'node:fs';

const rows = process.argv.slice(2).map((arg) => {
  const [label, file] = arg.split('=');
  const { total } = JSON.parse(readFileSync(file, 'utf8'));
  const pct = (k) => `${total[k].pct}%`;
  return `| ${label} | ${pct('statements')} | ${pct('branches')} | ${pct('functions')} | ${pct('lines')} |`;
});

console.log(['### Test coverage', '', '| Package | Statements | Branches | Functions | Lines |', '| --- | --- | --- | --- | --- |', ...rows].join('\n'));
