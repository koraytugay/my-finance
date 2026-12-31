import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Change, Data, Week } from '../src/types.ts';
import { dayLine, insights, weekLine } from '../src/lib/insights.ts';
import { addDay, addSyncs, empty, setWeeks, type Holding, type Row } from '../src/lib/source.ts';
import { activity, crossings, dividends, drawdown, fixedOn, followXeqt, highs, movers, periods, priceMove, range, registration, rolling52, sortBy, streaks, summary, taxRate, weekly, yearTable } from '../src/lib/calc.ts';

// Made-up numbers.
const w = (d: string, cad: number, xeqt = 10, usd = cad / 2): Week => ({ d, cad, usd, xeqt, stocks: cad, fixed: 0, metals: 0, crypto: 0 });
const weeks = [w('2024-12-20', 100), w('2024-12-27', 120, 11), w('2025-01-03', 90, 12), w('2025-01-31', 150, 12), w('2025-02-07', 160, 15)];

test('a year is measured from the last week of the year before', () => {
    assert.deepEqual(range(weeks, '2025').map(x => x.d), ['2024-12-27', '2025-01-03', '2025-01-31', '2025-02-07']);
    assert.equal(range(weeks, '2024').length, 2);
});
test('months and years add up to the whole growth', () => {
    for (const len of [4, 7] as const) assert.equal(periods(weeks, 'CAD', len).reduce((s, p) => s + p.v, 0), 60);
    assert.deepEqual(periods(weeks, 'CAD', 7).map(p => p.v), [20, 30, 10]);
});
test('highs, drawdown and streaks', () => {
    assert.deepEqual(highs(weeks, 'CAD').map(h => h.up), [20, 30, 10]);
    assert.deepEqual(drawdown(weeks, 'CAD').map(d => d.v), [0, 0, -30, 0, 0]);
    assert.deepEqual(streaks(weekly(weeks, 'CAD')).map(s => [s.n, s.up]), [[1, true], [1, false], [2, true]]);
});
test('XEQT starts from the same money, also in USD with a moving exchange rate', () => {
    assert.equal(followXeqt(weeks, 'CAD').at(-1), 150);
    assert.equal(followXeqt([w('2025-01-01', 100, 10, 50), w('2025-01-08', 100, 10, 100)], 'USD')[1], 100);
});
test('a jump over two marks counts both', () => {
    assert.deepEqual(crossings([w('a', 90), w('b', 210)], 'CAD', 100).map(c => [c.at, c.weeks]), [[100, 1], [200, 0]]);
});
test('leaving one account for another on the same day is a move', () => {
    const c = (broker: string, n: number, t = 'AAA'): Change => ({ d: '2025-01-01', t, broker, account: 'RRSP', n, value: n * 10 });
    assert.deepEqual(activity([c('X', -5), c('Y', 5), c('X', 2, 'BBB')]).map(a => [a.kind, a.where]), [['moved', 'X RRSP → Y RRSP'], ['bought', 'X RRSP']]);
});
test('movers and the rest add up to the change', () => {
    const data = { days: [{ d: 'a', cad: 100, usd: 1 }, { d: 'b', cad: 175, usd: 1 }], tickers: { A: { t: 'A', price: [10, 12], shares: [10, 15] } } } as unknown as Data;
    const m = movers(data, 0, 1);
    assert.deepEqual([m.list[0].v, m.other, m.total], [20, 55, 75]);
    const later = movers(data, 0, 1, 90);
    assert.deepEqual([later.other, later.total], [65, 85]);
});
test('a price move needs a price on both days', () => {
    const data = { tickers: { A: { t: 'A', price: [10, 12, null] } } } as unknown as Data;
    assert.equal(Math.round(priceMove(data, 'A', 0, 1)!), 20);
    assert.equal(priceMove(data, 'A', 0, 2), null);
    assert.equal(priceMove(data, 'B', 0, 1), null);
});
test('fixed income on a day is cash and the bond part of each ETF', () => {
    const data = { tickers: { Cash: { price: [1, 1], shares: [100, 150], mix: { fixedIncome: 1 } }, A: { price: [10, null], shares: [10, null], mix: { us: .8, fixedIncome: .2 } }, B: { price: [5, 5], shares: [9, 9], mix: { us: 1 } } } } as unknown as Data;
    assert.deepEqual([fixedOn(data, 0), fixedOn(data, 1)], [120, 150]);
});
test('sorting keeps rows without a number last, both ways', () => {
    const list = [null, -5, 3, 0], id = (x: number | null) => x;
    assert.deepEqual(sortBy(list, id, false), [3, 0, -5, null]);
    assert.deepEqual(sortBy(list, id, true), [-5, 0, 3, null]);
});
test('the year table chains, and falls are measured from the all-time high', () => {
    const [a, b] = yearTable(weeks, 'CAD');
    assert.equal(a.end, b.start);
    assert.deepEqual([b.v, b.peak, b.fall, b.fallPct], [40, 160, -30, -25]);
    assert.equal(summary(weeks, 'CAD')[0].v, 60);
});
test('rolling 52 weeks finds the best, worst and latest stretch', () => {
    const ws = Array.from({ length: 55 }, (_, i) => w(String(i), i === 53 ? 300 : i === 54 ? 90 : 100 + i));
    const r = rolling52(ws, 'CAD', 'v')!;
    assert.deepEqual([r.count, r.best.v, r.worst.v, r.now.v], [3, 199, -12, -12]);
    assert.equal(rolling52(ws.slice(0, 52), 'CAD', 'v'), null);
});
test('bank cash is Non-Registered; income uses the value held now', () => {
    const data = {
        lots: [{ t: 'VTI', broker: 'X', account: 'RRSP', registered: true, n: 1, value: 25 }, { t: 'VTI', broker: 'X', account: 'Non-Registered', registered: false, n: 3, value: 75 }, { t: 'Cash', broker: 'B', account: 'CASH', registered: false, n: 100, value: 100 }],
        tickers: { VTI: { t: 'VTI', price: [25], shares: [4], mix: { us: 1 } } },
    } as unknown as Data;
    assert.deepEqual(registration(data).map(g => [g.v, g.parts.map(p => p.k)]), [[25, ['RRSP']], [175, ['Bank cash', 'Investments']]]);
    const d = dividends(data, false, '2029-01');
    assert.deepEqual([d.total, d.registered], [3, .25]);
});
test('income uses the fixed yields and pay months, and marks an ETF it does not know', () => {
    const lot = (t: string) => ({ t, broker: 'X', account: 'RRSP', registered: true, n: 10, value: 1000 });
    const d = dividends({ lots: [lot('TSE:XEF'), lot('NEW')], tickers: { 'TSE:XEF': { mix: { us: 1 }, price: [] }, NEW: { mix: { us: 1 }, price: [] } } } as unknown as Data, false, '2029-01');
    assert.deepEqual(d.rows.map(r => [r.t, r.yield, +r.year.toFixed(6)]), [['TSE:XEF', 2.2, 22], ['NEW', null, 0]]);
    assert.deepEqual([d.months[5], d.months[11], d.months[2]].map(v => +v.toFixed(6)), [11, 11, 0]);
});
test('registered accounts have no tax', () => {
    const data = { lots: [{ t: 'VTI', broker: 'X', account: 'RRSP', registered: true, n: 5, value: 50 }], tickers: { VTI: { t: 'VTI', mix: { us: 1 }, price: [10], shares: [5] } } } as unknown as Data;
    assert.deepEqual([dividends(data, true, '2029-01').total, dividends(data, true, '2029-01').tax], [.5, 0]);
});
test('tax only touches the Non-Registered part, by what the ETF holds', () => {
    assert.equal(+taxRate('X', { canada: 1 }).toFixed(4), .207);
    assert.equal(+taxRate('X', { canada: .5, us: .5 }).toFixed(4), .3035);
    assert.equal(taxRate('TSE:ZRE', { canada: 1 }), .18);
    const lot = (registered: boolean, t: string, n: number) => ({ t, broker: 'X', account: '', registered, n, value: n * 10 });
    const data = { lots: [lot(true, 'VTI', 5), lot(false, 'VTI', 5), lot(false, 'Cash', 10)], tickers: { VTI: { t: 'VTI', mix: { us: 1 }, price: [10], shares: [10] } } } as unknown as Data;
    const a = dividends(data, true, '2029-01'), b = dividends(data, false, '2029-01');
    assert.deepEqual([b.total, b.tax, a.total, a.tax, a.gross, a.registered, a.months[2]].map(v => +v.toFixed(6)), [3, 1, 2, 1, 3, .5, .3]);
    const cash = a.rows.find(r => r.t === 'Cash')!;
    assert.deepEqual([cash.gross, cash.tax, cash.year], [2, .8, 1.2]);
});
test('the promotion pays up to and including its last month, then ends', () => {
    const data = { ...empty(), promotion: { name: 'P', monthly: 100, last: '2030-03' } };
    const at = (m: string, net = false) => dividends(data, net, m);
    assert.deepEqual(['2028-12', '2029-04', '2029-05', '2030-03', '2030-04'].map(m => at(m).total), [1200, 1200, 1100, 100, 0]);
    assert.deepEqual([at('2028-12', true).total, at('2028-12', true).tax], [720, 480]);
    assert.deepEqual([at('2030-03').months[2], at('2030-03').months[3], at('2030-04').rows.length], [100, 0, 0]);
    assert.equal(dividends(empty(), false, '2028-12').rows.length, 0);
});
test('a new sync replaces the same day, starts a new one, and lists what changed', () => {
    const h = (count: number, unitPrice: number): Holding => ({ ticker: 'A', brokerage: 'X', account: 'TFSA', count, unitPrice, sum: count * unitPrice, strategy: 's', allocationPct: { us: 1 }, registered: true, symbol: 'A' });
    const data = empty();
    addDay(data, { d: '2026-12-24', holdings: [h(10, 5)], fx: 2 });
    addDay(data, { d: '2026-12-28', holdings: [h(12, 5)], fx: 2 });
    addDay(data, { d: '2026-12-28', holdings: [h(13, 6)], fx: 2 });
    assert.deepEqual(data.days, [{ d: '2026-12-24', cad: 50, usd: 25 }, { d: '2026-12-28', cad: 78, usd: 39 }]);
    assert.deepEqual([data.tickers.A.price, data.tickers.A.shares], [[5, 6], [10, 13]]);
    assert.deepEqual(data.changes.map(c => [c.d, c.n]), [['2026-12-28', 3]]);
    addDay(data, { d: '2026-12-28', holdings: [h(10, 6)], fx: 2 });
    assert.equal(data.changes.length, 0);
});
test("the sheet's last row is the week in progress, dated by the sync until its Friday; no row is ever added", () => {
    const row = (date: string, totalCAD: number): Row => ({ date, stocks: 0, fixed: 0, preciousMetals: 0, crypto: 0, totalCAD, totalUSD: 1 });
    const now = { d: '2026-12-28', holdings: [], fx: 1 }, benchmarks = { benchmarks: { XEQT: { weeklyPrices: [1, 2] } } }, synced = '2026-12-28T21:45:00Z';
    const weeks = (rows: Row[]) => { const d = empty(); setWeeks(d, { rows, benchmarks, synced }, now); return d.weeks.map(w => [w.d, w.cad]); };
    assert.deepEqual(weeks([row('2026-12-25', 7), row('2027-01-01', 8)]), [['2026-12-25', 7], ['2026-12-28', 0]]);
    assert.deepEqual(weeks([row('2026-12-18', 6), row('2026-12-25', 7)]), [['2026-12-18', 6], ['2026-12-25', 0]]);
});
test('a first week of a new year, a year without weeks, and a single day do not break anything', () => {
    const w = (d: string, cad: number) => ({ d, stocks: cad, fixed: 0, metals: 0, crypto: 0, cad, usd: cad, xeqt: 1 });
    const weeks = [w('2026-12-18', 10), w('2026-12-25', 11), w('2027-01-01', 12)];
    assert.equal(range(weeks, '2030').length, 3);
    assert.deepEqual(summary(weeks, 'CAD').map(s => [s.v, s.monthly]), [[2, null], [1, null], [2, null]]);
    const data = empty();
    addDay(data, { d: '2027-01-01', holdings: [{ ticker: 'A', brokerage: 'X', account: 'TFSA', count: 1, unitPrice: 12, sum: 12, strategy: 's', allocationPct: { us: 1 }, registered: true, symbol: 'A' }], fx: 1 });
    data.weeks = weeks;
    assert.ok(insights(data).length > 5);
});
test('this week uses every sync once, the day value where there is none, and forgets the week before', () => {
    const data = { ...empty(), weeks: [w('2026-12-25', 10), w('2026-12-30', 16)], days: [['2026-12-25', 10], ['2026-12-28', 12], ['2026-12-29', 14], ['2026-12-30', 16]].map(([d, cad]) => ({ d: d as string, cad: cad as number, usd: 1 })) };
    addSyncs(data, [{ t: '2026-12-29T21:00:00Z', cad: 14 }, { t: '2026-12-25T21:00:00Z', cad: 9 }, { t: '2026-12-29T15:00:00Z', cad: 13 }]);
    addSyncs(data, [{ t: '2026-12-29T10:00:00-05:00', cad: 13 }, { t: '2026-12-30T15:00:00Z', cad: 15 }]);
    assert.deepEqual(data.syncs!.map(s => s.cad), [13, 14, 15]);
    const line = weekLine({ ...data, synced: '2026-12-30T18:00:00Z' });
    assert.deepEqual(line.values, [10, 12, 13, 14, 15, 16]);
    assert.deepEqual(line.marks, ['28', '29', '30', '31', '1'].map((label, i) => ({ x: i / 5, label })));
    // Monday's end, Tuesday 10:00 and 16:00, Wednesday 10:00 and 13:00.
    assert.deepEqual(line.x.map(x => +(x * 5).toFixed(3)), [0, 1, 1.125, 1.875, 2.125, 2.5]);
    assert.deepEqual(weekLine({ ...data, syncs: undefined }).values, [10, 12, 14, 16]);
    // On the weekend after it, the week is full and has no extra days.
    const weekend = weekLine({ ...data, days: [...data.days, { d: '2027-01-02', cad: 16, usd: 1 }], synced: '2027-01-02T18:00:00Z' });
    assert.deepEqual([weekend.marks.length, weekend.x.at(-1)], [5, 1]);
});
test('XEQT starts from the same money as the week and the day', () => {
    const data = { ...empty(), synced: '2026-12-29T18:00:00Z', weeks: [w('2026-12-25', 100, 10), w('2026-12-29', 130, 12)], days: [['2026-12-25', 100], ['2026-12-28', 120], ['2026-12-29', 130]].map(([d, cad]) => ({ d: d as string, cad: cad as number, usd: 1 })) };
    addSyncs(data, [{ t: '2026-12-28T21:00:00Z', cad: 120, xeqt: 8 }, { t: '2026-12-29T15:00:00Z', cad: 125, xeqt: 10 }, { t: '2026-12-29T18:00:00Z', cad: 130, xeqt: 12 }]);
    assert.deepEqual(weekLine(data).other, [100, 80, 100, 120]);
    assert.deepEqual([dayLine(data).values, dayLine(data).other, dayLine(data).x], [[120, 125, 130], [120, 150, 180], [0, .125, .5]]);
    // On the first day after a finished week, from that week's price.
    const monday = { ...data, days: data.days.slice(0, 2), syncs: data.syncs!.slice(0, 1), weeks: [data.weeks[0], w('2026-12-28', 120, 8)] };
    assert.deepEqual([dayLine(monday).values, dayLine(monday).other], [[100, 120], [100, 80]]);
    // Older data has no prices: no line, or only the ones there are.
    assert.deepEqual(dayLine({ ...data, syncs: data.syncs!.map(({ t, cad }) => ({ t, cad })) }).other.filter(v => v !== null), []);
    assert.deepEqual(insights(data, '2026-12-29')[0].title, '+$10 today');
    assert.deepEqual(insights(data, '2026-12-30')[0].title, '+$10 on Dec 29');
});
