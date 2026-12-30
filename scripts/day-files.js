// encrypted/days/YYYY-MM-DD.enc: one file per day, the permanent record. Each sync rewrites today's and never touches the others.
// { d, t, holdings, fx, syncs: [{ t, cad, xeqt }] }: the holdings and exchange rate of the day's last sync, at `t`, and the total at every sync.
const fs = require('fs');
const path = require('path');
const { encrypt, decrypt } = require('./crypto-utils');

const DAYS_DIR = path.join(__dirname, '..', 'encrypted', 'days');
const fileOf = d => path.join(DAYS_DIR, `${d}.enc`);

/** The day in Toronto. Same as in src/lib/source.ts. */
const dayOf = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });

/** A day with one more sync. The holdings are those of the latest one. */
function addSync(day, { t, holdings, fx, xeqt }) {
  const sync = { t: new Date(t).toISOString(), cad: holdings.reduce((s, h) => s + h.sum, 0), xeqt: xeqt?.currentPrice ?? xeqt?.weeklyPrices?.at(-1) };
  const syncs = [...(day?.syncs ?? []).filter(s => s.t !== sync.t), sync].sort((a, b) => a.t.localeCompare(b.t));
  const latest = !day || sync.t >= day.t ? { t: sync.t, holdings, fx } : { t: day.t, holdings: day.holdings, fx: day.fx };
  return { d: dayOf(t), ...latest, syncs };
}

/** Throws when the file is there but does not open, rather than replace it. */
const readDay = (d, password) => fs.existsSync(fileOf(d)) ? decrypt(JSON.parse(fs.readFileSync(fileOf(d), 'utf8')), password) : null;

function writeDay(day, password) {
  fs.mkdirSync(DAYS_DIR, { recursive: true });
  fs.writeFileSync(fileOf(day.d), JSON.stringify(encrypt(day, password, { gzip: true }), null, 2));
}

const saveDay = (sync, password) => writeDay(addSync(readDay(dayOf(sync.t), password), sync), password);

module.exports = { addSync, dayOf, readDay, writeDay, saveDay };
