const MAX_JUMP = 0.2;
const total = holdings => holdings.reduce((s, h) => s + h.sum, 0);
const isNumber = v => /^-?[\d.]+$/.test(String(v).replace(/[$,\s]/g, ''));

/**
 * Why what was read from the sheet should not replace what is saved; empty when it is fine.
 * The messages end up in the public workflow log: no amounts, tickers or accounts in them.
 */
function problems(saved, { holdings, history, tabs }) {
  const found = [];
  if (!holdings.length || !(total(holdings) > 0)) found.push('there are no holdings');
  if (!history.length) found.push('there are no weeks');

  // Count is a number or blank. Prices may fail for a moment (#N/A), live ones replace them.
  const badCounts = (tabs?.Holdings ?? []).slice(1).filter(r => r?.[0] && r[4] !== undefined && r[4] !== '' && !isNumber(r[4])).length;
  if (badCounts) found.push(`${badCounts} rows of Holdings have a Count that is not a number`);

  // The last saved week is still in progress, so it may go.
  const dates = new Set(history.map(r => r.date));
  const gone = (saved.history ?? []).slice(0, -1).filter(r => !dates.has(r.date)).length;
  if (gone) found.push(`${gone} finished weeks are missing`);

  const before = total(saved.holdings ?? []);
  if (before > 0 && Math.abs(total(holdings) / before - 1) > MAX_JUMP) found.push(`the total changed by more than ${MAX_JUMP * 100}% since the last sync`);
  return found;
}

module.exports = { problems };
