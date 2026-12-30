// Turns the files of my-finance into the site's data. Used by scripts/build-data.ts and, for what is newer, by the browser.
import type { Data, Lot, Sync, Week } from '../types.ts';
import { sum } from './calc.ts';

export interface Holding {
    ticker: string; brokerage: string; account: string; count: number; unitPrice: number; sum: number;
    strategy: string; allocationPct: Record<string, number>; dayChangePct?: number; registered: boolean; symbol: string;
}
export interface Row { date: string; stocks: number; fixed: number; preciousMetals: number; crypto: number; totalCAD: number; totalUSD: number }
export interface Benchmarks { benchmarks: { XEQT: { weeklyPrices: number[]; currentPrice?: number } } }
/** The holdings at the last sync of a day. */
export interface Snapshot { d: string; holdings: Holding[]; fx: number }
/** encrypted/days/<d>.enc, see scripts/day-files.js. `t` is the last sync's time. */
export interface DayFile extends Snapshot { t: string; syncs: Sync[] }
export interface Latest { rows: Row[]; benchmarks: Benchmarks; synced: string }

/** The day in Toronto. */
export const dayOf = (t: string) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
/** Every day from `a` to `b`, both included. */
export function daysBetween(a: string, b: string) {
    const out: string[] = [];
    for (let t = Date.parse(a); t <= Date.parse(b); t += 864e5) out.push(new Date(t).toISOString().slice(0, 10));
    return out;
}
export const empty = (): Data => ({ synced: '', weeks: [], days: [], syncs: [], lots: [], tickers: {}, changes: [], promotion: null });

/** Adds a day, or replaces the last one when it is the same day. */
export function addDay(data: Data, { d, holdings, fx }: Snapshot) {
    if (data.days.at(-1)?.d !== d) {
        data.days.push({ d, cad: 0, usd: 0 });
        for (const t of Object.values(data.tickers)) { t.price.push(null); t.shares.push(null); }
    }
    const n = data.days.length, i = n - 1, cad = sum(holdings.map(h => h.sum)), first = n === 1;
    data.days[i] = { d, cad, usd: cad / fx };
    for (const t of Object.values(data.tickers)) { t.price[i] = null; t.shares[i] = null; t.dayPct = null; }
    for (const h of holdings) {
        const t = (data.tickers[h.ticker] ??= { t: h.ticker, strategy: h.strategy, mix: h.allocationPct, dayPct: null, price: Array(n).fill(null), shares: Array(n).fill(null) });
        t.dayPct = h.dayChangePct ?? null;
        if (h.count <= 0) continue;
        t.price[i] = h.unitPrice;
        t.shares[i] = (t.shares[i] ?? 0) + h.count;
        t.strategy = h.strategy;
        t.mix = h.allocationPct;
    }
    const lots: Lot[] = holdings.filter(h => h.count > 0).map(h => ({ t: h.ticker, broker: h.brokerage, account: h.account, registered: !!h.registered, n: h.count, value: h.sum }));
    if (!first) {
        const total = (ls: Lot[]) => {
            const m = new Map<string, { l: Lot; n: number }>();
            for (const l of ls) { const k = [l.broker, l.account, l.t].join('|'); m.set(k, { l, n: (m.get(k)?.n ?? 0) + l.n }); }
            return m;
        };
        const before = total(data.lots), after = total(lots), price = new Map(holdings.map(h => [[h.brokerage, h.account, h.ticker].join('|'), h.unitPrice]));
        for (const k of new Set([...before.keys(), ...after.keys()])) {
            const diff = (after.get(k)?.n ?? 0) - (before.get(k)?.n ?? 0);
            if (Math.abs(diff) < 0.005) continue;
            const { l } = (after.get(k) ?? before.get(k))!, value = diff * (price.get(k) ?? l.value / l.n);
            const same = data.changes.find(c => c.d === d && c.t === l.t && c.broker === l.broker && c.account === l.account);
            if (same) { same.n += diff; same.value += value; } else data.changes.push({ d, t: l.t, broker: l.broker, account: l.account, n: diff, value });
        }
        // Bought and sold again on the same day.
        data.changes = data.changes.filter(c => Math.abs(c.n) >= 0.005);
    }
    data.lots = lots;
}

const xeqtOf = ({ benchmarks: { XEQT: x } }: Benchmarks) => x.currentPrice ?? x.weeklyPrices.at(-1)!;
/** Whether a sync belongs to the week in progress; `before` is the date of the last finished week. */
const inWeek = (t: string, before: string) => dayOf(t) > before;
/** Adds syncs of the week in progress, and drops those of the weeks before it. */
export function addSyncs(data: Data, syncs: Sync[]) {
    const before = data.weeks.at(-2)?.d ?? '', all = new Map([...data.syncs ?? [], ...syncs].map(s => [new Date(s.t).toISOString(), s]));
    data.syncs = [...all].filter(([t]) => inWeek(t, before)).sort(([a], [b]) => a.localeCompare(b)).map(([t, s]) => ({ ...s, t }));
}

/** The sheet's weekly rows. The last one is always the week in progress (see AGENTS.md), so it takes the newest holdings. */
export function setWeeks(data: Data, { rows, benchmarks, synced }: Latest, { holdings, fx }: Snapshot) {
    const xeqt = benchmarks.benchmarks.XEQT, today = dayOf(synced);
    const weeks: Week[] = rows.map((r, i) => ({ d: r.date, stocks: r.stocks, fixed: r.fixed, metals: r.preciousMetals, crypto: r.crypto, cad: r.totalCAD, usd: r.totalUSD, xeqt: xeqt.weeklyPrices[Math.min(i, xeqt.weeklyPrices.length - 1)] }));
    const part = (...keys: string[]) => sum(holdings.map(h => sum(keys.map(k => h.sum * (h.allocationPct[k] ?? 0))))), cad = sum(holdings.map(h => h.sum));
    Object.assign(weeks.at(-1)!, {
        // The sheet dates it by its Friday, which can be in the next month or year: until then, the day of the sync.
        d: weeks.at(-1)!.d < today ? weeks.at(-1)!.d : today, stocks: part('us', 'canada', 'developed', 'emerging'), fixed: part('fixedIncome'), metals: part('preciousMetals'), crypto: part('crypto'),
        cad, usd: cad / fx, xeqt: xeqtOf(benchmarks),
    });
    data.weeks = weeks;
    data.synced = synced;
}
