// Every number the site shows. "Growth" is any change in net worth, whatever caused it.
import type { Change, Currency, Data, Week } from '../types.ts';
import { CASH_YIELD, TAX, TAX_BY_ETF, YIELDS } from '../yields.ts';

export const val = (w: { cad: number; usd: number }, cur: Currency) => (cur === 'USD' ? w.usd : w.cad);
export const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
/** XEQT's price in the chosen currency, at that week's exchange rate. */
export const xeqt = (w: Week, cur: Currency) => (cur === 'USD' ? w.xeqt * w.usd / w.cad : w.xeqt);

/** Weeks of a range, starting with the week it's measured from: the last one of the year before. All of them for a year without any. */
export function range(weeks: Week[], r: string): Week[] {
    if (r === '52w') return weeks.slice(-53);
    if (/^\d{4}$/.test(r)) {
        const first = weeks.findIndex(w => w.d.startsWith(r));
        return first < 0 ? weeks : weeks.slice(Math.max(0, first - 1)).filter(w => w.d.slice(0, 4) <= r);
    }
    return weeks;
}
export const years = (weeks: Week[]) => [...new Set(weeks.map(w => w.d.slice(0, 4)))].sort();

/** What the first week's money would be if it had only followed XEQT. */
export const followXeqt = (ws: Week[], cur: Currency) => ws.map(w => val(ws[0], cur) * xeqt(w, cur) / xeqt(ws[0], cur));

export interface Step { d: string; v: number; p: number; xv: number; xp: number }
function step(a: Week, b: Week, d: string, cur: Currency): Step {
    const from = val(a, cur), v = val(b, cur) - from, xp = (xeqt(b, cur) / xeqt(a, cur) - 1) * 100;
    return { d, v, p: v / from * 100, xp, xv: from * xp / 100 };
}
export const weekly = (ws: Week[], cur: Currency) => ws.slice(1).map((w, i) => step(ws[i], w, w.d, cur));

/** Growth per month ('YYYY-MM') or year ('YYYY'), from the last week of the one before. */
export function periods(weeks: Week[], cur: Currency, len: 4 | 7): Step[] {
    const last = new Map<string, Week>();
    for (const w of weeks) last.set(w.d.slice(0, len), w);
    const keys = [...last.keys()];
    return keys.map((k, i) => step(i ? last.get(keys[i - 1])! : weeks[0], last.get(k)!, k, cur));
}

export interface High { d: string; v: number; up: number; upPct: number }
/** Each week that beat every week before it, and by how much. */
export function highs(weeks: Week[], cur: Currency): High[] {
    const out: High[] = [];
    let peak = val(weeks[0], cur);
    for (const w of weeks.slice(1)) {
        const v = val(w, cur);
        if (v > peak) { out.push({ d: w.d, v, up: v - peak, upPct: (v / peak - 1) * 100 }); peak = v; }
    }
    return out;
}
/** Distance below the highest week so far: 0 or negative. */
export function drawdown(weeks: Week[], cur: Currency) {
    let peak = -Infinity, peakDate = '';
    return weeks.map(w => {
        const v = val(w, cur);
        if (v >= peak) { peak = v; peakDate = w.d; }
        return { d: w.d, v: v - peak, p: (v / peak - 1) * 100, peak, peakDate };
    });
}

export interface Streak { from: string; to: string; n: number; v: number; up: boolean }
export function streaks(steps: Step[]): Streak[] {
    const out: Streak[] = [];
    for (const s of steps) {
        const up = s.v >= 0, cur = out.at(-1);
        if (cur && cur.up === up) { cur.to = s.d; cur.n++; cur.v += s.v; }
        else out.push({ from: s.d, to: s.d, n: 1, v: s.v, up });
    }
    return out;
}

/** The first week at or above each round amount. */
export function crossings(weeks: Week[], cur: Currency, every = 50_000) {
    const out: { at: number; d: string; weeks: number }[] = [];
    let next = Math.ceil((val(weeks[0], cur) + 1) / every) * every, from = 0;
    weeks.forEach((w, i) => {
        while (val(w, cur) >= next) { out.push({ at: next, d: w.d, weeks: i - from }); next += every; from = i; }
    });
    return out;
}

export interface Position { t: string; value: number; weight: number; price: number; since: number | null; accounts: number }
export function positions(data: Data): Position[] {
    const total = sum(data.lots.map(l => l.value));
    return [...new Set(data.lots.map(l => l.t))].map(t => {
        const lots = data.lots.filter(l => l.t === t), value = sum(lots.map(l => l.value));
        return { t, value, weight: value / total * 100, price: value / sum(lots.map(l => l.n)), since: priceChange(data, t), accounts: lots.length };
    }).sort((a, b) => b.value - a.value);
}
export const isCash = (t: string) => t.toUpperCase() === 'CASH';
/** Price change in % since the first daily price we have. */
export function priceChange(data: Data, t: string): number | null {
    const p = data.tickers[t]?.price.filter(v => v !== null) ?? [];
    return isCash(t) || p.length < 2 ? null : (p.at(-1)! / p[0] - 1) * 100;
}

/** What moved net worth between two days: each ETF's price, and everything else (trades and cash) as one.
 * `start` is the net worth to measure from, when a weekly record differs from that day's last sync. */
export function movers(data: Data, from: number, to: number, start = data.days[from].cad) {
    const list = Object.values(data.tickers).filter(t => !isCash(t.t)).map(t => {
        const n = t.shares[from], a = t.price[from], b = t.price[to];
        return { t: t.t, v: n && a && b ? n * (b - a) : 0 };
    }).filter(m => Math.abs(m.v) >= 1).sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
    const total = data.days[to].cad - start;
    return { list, total, other: total - sum(list.map(m => m.v)) };
}
/** An ETF's price change in % between two days; null without a price on both. */
export function priceMove(data: Data, t: string, from: number, to: number): number | null {
    const a = data.tickers[t]?.price[from], b = data.tickers[t]?.price[to];
    return a && b ? (b / a - 1) * 100 : null;
}
/** Fixed income on a day, cash included. */
export const fixedOn = (data: Data, i: number) => sum(Object.values(data.tickers).map(t => (t.price[i] ?? 0) * (t.shares[i] ?? 0) * (t.mix.fixedIncome ?? 0)));
/** Sorted by one number, those without it last either way. */
export function sortBy<T>(list: T[], get: (x: T) => number | null, asc: boolean): T[] {
    return [...list].sort((x, y) => {
        const a = get(x), b = get(y);
        return a === null || b === null ? +(a === null) - +(b === null) : asc ? a - b : b - a;
    });
}
/** Last day on or before a date; the first day if there is none. */
export const dayIndex = (data: Data, d: string) => Math.max(0, data.days.findLastIndex(x => x.d <= d));

export interface Activity { d: string; kind: 'bought' | 'sold' | 'moved' | 'cash'; t: string; n: number; value: number; where: string }
/** Readable activity: shares that left one account and reached another on the same day are one move. */
export function activity(changes: Change[]): Activity[] {
    const out: Activity[] = [], used = new Set<Change>();
    const where = (c: Change) => (isCash(c.t) && c.account.toUpperCase() === 'CASH' ? c.broker : `${c.broker} ${c.account}`);
    for (const c of changes) {
        if (used.has(c)) continue;
        used.add(c);
        const twin = changes.find(o => !used.has(o) && o.d === c.d && o.t === c.t && Math.abs(o.n + c.n) < 0.005);
        if (twin) {
            used.add(twin);
            const [a, b] = c.n < 0 ? [c, twin] : [twin, c];
            out.push({ d: c.d, kind: 'moved', t: c.t, n: b.n, value: b.value, where: `${where(a)} → ${where(b)}` });
        } else out.push({ d: c.d, kind: isCash(c.t) ? 'cash' : c.n > 0 ? 'bought' : 'sold', t: c.t, n: c.n, value: c.value, where: where(c) });
    }
    return out.sort((a, b) => b.d.localeCompare(a.d) || Math.abs(b.value) - Math.abs(a.value));
}

export const REGIONS: [string, string][] = [
    ['us', 'US stocks'], ['developed', 'Developed markets'], ['canada', 'Canadian stocks'], ['emerging', 'Emerging markets'],
    ['fixedIncome', 'Fixed income & cash'], ['preciousMetals', 'Precious metals'], ['crypto', 'Crypto'],
];
/** Current value split by region or asset class, or by a field of each lot. */
export function split(data: Data, by: 'region' | 'broker' | 'strategy') {
    const m = new Map<string, number>();
    const add = (k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);
    for (const l of data.lots) {
        const t = data.tickers[l.t];
        if (by === 'region') for (const [k, label] of REGIONS) add(label, l.value * (t.mix[k] ?? 0));
        else if (by === 'strategy') add(t.strategy, l.value);
        else add(l[by], l.value);
    }
    const total = sum([...m.values()]);
    return [...m].map(([k, v]) => ({ k, v, p: v / total * 100 })).filter(x => x.v >= 0.5).sort((a, b) => b.v - a.v);
}

/** Registered and Non-Registered, with the accounts in each. Bank cash is Non-Registered. */
export function registration(data: Data) {
    const total = sum(data.lots.map(l => l.value));
    return [true, false].map(registered => {
        const lots = data.lots.filter(l => l.registered === registered), m = new Map<string, number>();
        for (const l of lots) {
            const k = registered ? l.account : isCash(l.t) ? 'Bank cash' : 'Investments';
            m.set(k, (m.get(k) ?? 0) + l.value);
        }
        const v = sum([...m.values()]);
        return { k: registered ? 'Registered' : 'Non-Registered', v, p: v / total * 100, parts: [...m].map(([k, v]) => ({ k, v, p: v / total * 100 })).filter(x => x.v >= 0.5).sort((a, b) => b.v - a.v) };
    });
}

/** One row per year: growth from the last week of the year before, and the deepest fall below the all-time high. */
export function yearTable(weeks: Week[], cur: Currency) {
    const dd = drawdown(weeks, cur);
    return periods(weeks, cur, 4).map(y => {
        const ws = weeks.filter(w => w.d.startsWith(y.d)), end = val(ws.at(-1)!, cur), falls = dd.filter(d => d.d.startsWith(y.d));
        const low = falls.reduce((a, b) => (b.p < a.p ? b : a));
        return { ...y, weeks: ws.length, start: end - y.v, end, peak: Math.max(...ws.map(w => val(w, cur))), fall: low.v, fallPct: low.p };
    });
}

/** Growth over the last 52 weeks, this year and all time, with the monthly average. */
export function summary(weeks: Week[], cur: Currency) {
    const y = weeks.at(-1)!.d.slice(0, 4);
    return ([['All time', 'all'], [`In ${y}`, y], ['52 weeks', '52w']] as const).map(([label, r]) => {
        const ws = range(weeks, r), start = val(ws[0], cur), now = val(ws.at(-1)!, cur);
        return { label, from: ws[0].d, start, now, v: now - start, p: (now / start - 1) * 100, /** Not from a few weeks: they would say little. */ monthly: ws.length > 4 ? (now - start) / (ws.length - 1) * 52 / 12 : null, peak: Math.max(...ws.map(w => val(w, cur))) };
    });
}

export interface Window52 { from: string; to: string; start: number; end: number; v: number; p: number; up: number; path: number[] }
/** Every 52-week stretch: the best, the worst and the latest. */
export function rolling52(weeks: Week[], cur: Currency, by: 'v' | 'p') {
    const all: Window52[] = [];
    for (let i = 0; i + 52 < weeks.length; i++) {
        const path = weeks.slice(i, i + 53).map(w => val(w, cur)), start = path[0], end = path[52];
        all.push({ from: weeks[i].d, to: weeks[i + 52].d, start, end, v: end - start, p: (end / start - 1) * 100, up: path.filter((v, k) => k && v >= path[k - 1]).length, path });
    }
    if (!all.length) return null;
    const sorted = [...all].sort((a, b) => b[by] - a[by]);
    return { best: sorted[0], worst: sorted.at(-1)!, now: all.at(-1)!, count: all.length };
}

const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
/** Tax on an ETF's payments in a Non-Registered account, 0-1, from what it holds. */
export function taxRate(t: string, mix: Record<string, number>) {
    const canada = mix.canada ?? 0, fixed = mix.fixedIncome ?? 0;
    return (TAX_BY_ETF[t] ?? canada * TAX.canadian + fixed * TAX.bonds + Math.max(0, 1 - canada - fixed) * TAX.foreign) / 100;
}
/**
 * Expected income a year from today's holdings: a fixed yield for each ETF and for cash, plus the promotion payments left
 * in the 12 months from `month` (YYYY-MM). `afterTax` takes the rough tax off every amount; `tax` is always the whole tax.
 */
export function dividends(data: Data, afterTax = false, month = thisMonth()) {
    const months = Array.from({ length: 12 }, () => 0);
    const p = data.promotion, promo = { t: p?.name ?? '', value: 0, gross: 0, tax: 0, year: 0, registered: 0, yield: null as number | null, promotion: true };
    const start = +month.slice(0, 4) * 12 + +month.slice(5) - 1, last = p ? +p.last.slice(0, 4) * 12 + +p.last.slice(5) - 1 : -1;
    if (p) for (let m = start; m < start + 12 && m <= last; m++) {
        const tax = p.monthly * TAX.cash / 100, kept = afterTax ? p.monthly - tax : p.monthly;
        promo.gross += p.monthly; promo.tax += tax; promo.year += kept; months[m % 12] += kept;
    }
    const held = positions(data).map(p => {
        const cash = isCash(p.t), [rate, paidIn] = cash ? [CASH_YIELD, months.map((_, m) => m)] : YIELDS[p.t] ?? [null, []];
        const gross = p.value * (rate ?? 0) / 100, registered = sum(data.lots.filter(l => l.t === p.t && l.registered).map(l => l.value)) * (rate ?? 0) / 100;
        const tax = (gross - registered) * (cash ? TAX.cash / 100 : taxRate(p.t, data.tickers[p.t].mix)), year = afterTax ? gross - tax : gross;
        for (const m of paidIn) months[m] += year / paidIn.length;
        return { t: p.t, value: p.value, gross, tax, year, registered, yield: rate, promotion: false };
    });
    const rows = [...held, ...(promo.gross ? [promo] : [])].sort((a, b) => b.year - a.year), value = sum(held.map(r => r.value));
    return {
        rows, months, value, yield: value ? sum(held.map(r => r.year)) / value * 100 : 0, total: sum(rows.map(r => r.year)),
        gross: sum(rows.map(r => r.gross)), tax: sum(rows.map(r => r.tax)), registered: sum(rows.map(r => r.registered)),
    };
}
