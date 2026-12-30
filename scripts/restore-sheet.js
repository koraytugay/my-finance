// Writes the last saved copy of the Google Sheet as CSV files in restored/ (not in git), to import in a new sheet.
// "<tab>.csv" has what was typed, formulas included; "<tab> (values).csv" has what the cells showed at the time.
const fs = require('fs');
const path = require('path');
const { decrypt } = require('./crypto-utils');

const root = path.join(__dirname, '..'), out = path.join(root, 'restored');
const password = process.env.PORTFOLIO_PASSWORD;
if (!password) { console.error('Set PORTFOLIO_PASSWORD.'); process.exit(1); }
const cell = v => /[",\n\r]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? '');
const csv = rows => rows.map(r => r.map(cell).join(',')).join('\n') + '\n';

const { savedAt, formulas, values } = decrypt(JSON.parse(fs.readFileSync(path.join(root, 'encrypted', 'sheet.enc'), 'utf8')), password);
fs.mkdirSync(out, { recursive: true });
for (const [suffix, tabs] of [['', formulas], [' (values)', values]]) {
  for (const [tab, rows] of Object.entries(tabs)) {
    fs.writeFileSync(path.join(out, `${tab}${suffix}.csv`), csv(rows));
    console.log(`restored/${tab}${suffix}.csv: ${rows.length} rows`);
  }
}
console.log(`The sheet as it was at ${savedAt}. These files are not encrypted: delete them when you are done.`);
