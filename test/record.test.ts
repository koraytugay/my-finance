import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { daysBetween, type DayFile, type Holding, type Row } from '../src/lib/source.ts';

const require = createRequire(import.meta.url);
const { problems } = require('../scripts/check-sync.js') as { problems(saved: { holdings: Holding[] | null; history: Row[] | null }, read: { holdings: Holding[]; history: Row[]; tabs?: Record<string, string[][]> }): string[] };
const { addSync } = require('../scripts/day-files.js') as { addSync(day: DayFile | null, s: { t: string; holdings: Holding[]; fx: number; xeqt: { currentPrice: number } }): DayFile };

// Made-up numbers.
const h = (...sums: number[]) => sums.map(sum => ({ sum })) as Holding[], weeks = (...dates: string[]) => dates.map(date => ({ date })) as Row[];
const saved = { holdings: h(60, 40), history: weeks('a', 'b', 'c') };

test('an ordinary sync, a new week and the first sync ever are fine', () => {
    assert.deepEqual(problems(saved, { holdings: h(110), history: weeks('a', 'b', 'c', 'd') }), []);
    assert.deepEqual(problems({ holdings: null, history: null }, { holdings: h(1), history: weeks('a') }), []);
});
test('the week in progress may be removed, finished ones may not', () => {
    assert.deepEqual(problems(saved, { holdings: h(100), history: weeks('a', 'b') }), []);
    assert.match(problems(saved, { holdings: h(100), history: weeks('b', 'c') }).join(), /1 finished weeks/);
});
test('empty tabs and big jumps are refused', () => {
    assert.match(problems(saved, { holdings: [], history: [] }).join(), /no holdings.*no weeks/);
    assert.match(problems(saved, { holdings: h(125), history: saved.history }).join(), /20%/);
    assert.match(problems(saved, { holdings: h(75), history: saved.history }).join(), /20%/);
});
test('a Count must be a number or blank', () => {
    const tabs = (...counts: string[]) => ({ Holdings: [['Brokerage'], ...counts.map(c => ['X', 'AAA', 'RRSP', '1', c])] });
    assert.deepEqual(problems(saved, { holdings: h(100), history: saved.history, tabs: tabs('1,200.5', '$30', '') }), []);
    assert.match(problems(saved, { holdings: h(100), history: saved.history, tabs: tabs('#REF!', '5') }).join(), /1 rows/);
});
test('a day keeps every sync once, and the holdings of its last one', () => {
    const at = (t: string, sum: number) => ({ t, holdings: h(sum), fx: 1.4, xeqt: { currentPrice: 30 } });
    let day = addSync(null, at('2026-01-06T02:00:00Z', 20));
    for (const s of [at('2026-01-05T15:00:00Z', 10), at('2026-01-06T02:00:00Z', 20)]) day = addSync(day, s);
    assert.equal(day.d, '2026-01-05'); // in Toronto
    assert.deepEqual(day.syncs.map(s => s.cad), [10, 20]);
    assert.equal(day.holdings[0].sum, 20);
});
test('days between two dates, over a month and a clock change', () => {
    assert.deepEqual(daysBetween('2026-02-27', '2026-03-01'), ['2026-02-27', '2026-02-28', '2026-03-01']);
    assert.equal(daysBetween('2026-03-01', '2026-03-31').length, 31);
});
