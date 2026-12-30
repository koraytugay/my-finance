// Sentences about the data. This week, the last 30 days and the last 6 months always come first; the others score themselves.
import type { CardData } from '../charts.tsx';
import type { Data } from '../types.ts';
import { crossings, drawdown, highs, isCash, movers, periods, positions, range, followXeqt, streaks, sum, val, weekly } from './calc.ts';
import { dayOf } from './source.ts';
import { count, date, day, money, month, name, pct, plural } from './format.ts';

export interface Insight {
    id: string; title: string; text: string; href: string; score: number;
    chart: CardData;
}

/** Net worth from the last finished week until now: every sync, or the day's value for a day without any. */
export function weekLine({ weeks, days, syncs = [] }: Data): number[] {
    const before = weeks.at(-2)!, live = weeks.at(-1)!, byDay = new Map<string, number[]>();
    for (const s of syncs) { const d = dayOf(s.t); byDay.set(d, [...byDay.get(d) ?? [], s.cad]); }
    const line = [before.cad, ...days.filter(d => d.d > before.d).flatMap(d => byDay.get(d.d) ?? [d.cad])];
    return line.length > 1 && line.at(-1) === live.cad ? line : [...line, live.cad];
}

export function insights(data: Data): Insight[] {
    const { weeks, days } = data, cur = 'CAD' as const, out: Insight[] = [];
    const steps = weekly(weeks, cur), last = steps.at(-1)!, n = steps.length;
    const add = (i: Insight) => out.push(i);
    /** The year is only shown when it isn't this one. */
    const start = (d: string) => (d.slice(0, 4) === days.at(-1)!.d.slice(0, 4) ? day(d) : date(d));
    const span = (ws: { d: string; cad: number }[]): [string, string] => [`${start(ws[0].d)} · ${money(ws[0].cad)}`, `Now · ${money(ws.at(-1)!.cad)}`];
    const tail = (k: number) => steps.slice(-k).map(s => s.v);

    const before = weeks.at(-2)!, live = weeks.at(-1)!;
    add({
        id: 'week', title: `${money(last.v, cur, { sign: true })} this week`, href: '#/growth', score: 101,
        text: `${pct(last.p, 2)} since ${day(before.d)}.`,
        chart: { type: 'line', fill: true, values: weekLine(data), ends: [`${start(before.d)} · ${money(before.cad)}`, `Now · ${money(live.cad)}`] },
    });

    const today = days.at(-1)!, cutoff = new Date(Date.parse(today.d) - 30 * 86400_000).toISOString().slice(0, 10);
    const from = Math.max(0, days.findLastIndex(d => d.d <= cutoff)), gain = today.cad - days[from].cad;
    add({
        id: 'days30', title: `${money(gain, cur, { sign: true })} in the last 30 days`, href: '#/growth', score: 100,
        text: `${pct(gain / days[from].cad * 100)} since ${day(days[from].d)}.`,
        chart: { type: 'line', values: days.slice(from).map(d => d.cad), ends: span(days.slice(from)) },
    });

    const half = new Date(`${today.d}T00:00:00Z`), dom = half.getUTCDate();
    half.setUTCMonth(half.getUTCMonth() - 6);
    if (half.getUTCDate() !== dom) half.setUTCDate(0); // Aug 31 → Feb 28, not Mar 3
    const w6 = weeks.slice(Math.max(0, weeks.findLastIndex(w => w.d <= half.toISOString().slice(0, 10)))), gain6 = today.cad - w6[0].cad;
    add({
        id: 'months6', title: `${money(gain6, cur, { sign: true })} in the last 6 months`, href: '#/growth', score: 99,
        text: `${pct(gain6 / w6[0].cad * 100)} since ${day(w6[0].d)}.`,
        chart: { type: 'line', values: w6.map(w => w.cad), ends: span(w6) },
    });

    const now = drawdown(weeks, cur).at(-1)!;
    if (now.v >= 0) add({ id: 'high', title: 'A new all-time high', href: '#/growth', score: 95, text: `Your ${highs(weeks, cur).length}th since ${date(weeks[0].d)}.`, chart: { type: 'line', values: weeks.slice(-26).map(w => w.cad), ends: span(weeks.slice(-26)) } });

    const order = steps.map((s, i) => [s.v, i]).sort((a, b) => b[0] - a[0]).slice(0, 10), growth = weeks.at(-1)!.cad - weeks[0].cad;
    add({
        id: 'ten', title: `Ten weeks made ${Math.round(sum(order.map(o => o[0])) / growth * 100)}% of your growth`, href: '#/growth', score: 58,
        text: `${money(sum(order.map(o => o[0])))} of ${money(growth)} since ${date(weeks[0].d)}.`,
        chart: { type: 'bars', values: steps.map(s => s.v), hot: order.map(o => o[1]), ends: [date(steps[0].d), 'This week'] },
    });

    const share = weeks.map(w => w.stocks / w.cad * 100);
    add({
        id: 'stocks', title: `${Math.round(share[0])}% → ${Math.round(share.at(-1)!)}% stocks`, href: '#/mix', score: 54,
        text: `Fixed income and cash went from ${Math.round(weeks[0].fixed / weeks[0].cad * 100)}% to ${Math.round(weeks.at(-1)!.fixed / weeks.at(-1)!.cad * 100)}% since ${date(weeks[0].d)}.`,
        chart: { type: 'line', values: share, ends: [`${date(weeks[0].d)} · ${Math.round(share[0])}%`, `Now · ${Math.round(share.at(-1)!)}%`] },
    });

    const priced = positions(data).filter(p => p.since !== null).sort((a, b) => b.since! - a.since!);
    const [best, bad] = [priced[0], priced.at(-1)] as (typeof priced[0] | undefined)[];
    const line = (t: string) => data.tickers[t].price.filter(v => v !== null) as number[];
    const price = (t: string): [string, string] => [`${day(days[data.tickers[t].price.findIndex(v => v !== null)].d)} · ${money(line(t)[0], 'CAD', { cents: true })}`, `Now · ${money(line(t).at(-1)!, 'CAD', { cents: true })}`];
    if (best) add({ id: 'up', title: `${name(best.t)} is up ${pct(best.since!, 0, false)}`, href: `#/holdings/${encodeURIComponent(best.t)}`, score: 50, text: `The best price change among your holdings since ${day(days[0].d)}.`, chart: { type: 'line', values: line(best.t), ends: price(best.t) } });
    if (bad) add({ id: 'down', title: `${name(bad.t)} is down ${pct(Math.abs(bad.since!), 0, false)}`, href: `#/holdings/${encodeURIComponent(bad.t)}`, score: 48, text: `The worst since ${day(days[0].d)}. It's ${pct(bad.weight, 1, false)} of your money.`, chart: { type: 'line', values: line(bad.t), ends: price(bad.t) } });

    const ys = periods(weeks, cur, 4), y = ys.at(-1)!, prev = ys.at(-2);
    if (prev) add({
        id: 'year', title: `${money(y.v, cur, { sign: true })} in ${y.d}`, href: `#/growth?r=${y.d}`, score: 52,
        text: `${pct(y.p)}. In ${prev.d} it was ${money(prev.v, cur, { sign: true })}, or ${pct(prev.p)}.`,
        chart: { type: 'line', values: range(weeks, y.d).map(w => w.cad), ends: span(range(weeks, y.d)) },
    });

    const yw = range(weeks, y.d), usd = (yw.at(-1)!.usd / yw[0].usd - 1) * 100;
    add({
        id: 'usd', title: `In US dollars: ${pct(usd)} this year`, href: `#/growth?r=${y.d}&c=USD`, score: 40 + Math.min(20, Math.abs(usd - y.p) * 3),
        text: `In Canadian dollars it's ${pct(y.p)}. The exchange rate made the difference.`,
        chart: { type: 'line', values: yw.map(w => w.usd), ends: [`${start(yw[0].d)} · ${money(yw[0].usd, 'USD')}`, `Now · ${money(yw.at(-1)!.usd, 'USD')}`] },
    });

    const w52 = range(weeks, '52w'), x = followXeqt(w52, cur).at(-1)!, diff = val(w52.at(-1)!, cur) - x;
    add({
        id: 'xeqt', title: `${money(diff, cur, { sign: true })} vs XEQT`, href: '#/growth?r=52w&x=1', score: 56,
        text: `Over 52 weeks you grew ${pct((val(w52.at(-1)!, cur) / val(w52[0], cur) - 1) * 100)}; XEQT did ${pct((x / val(w52[0], cur) - 1) * 100)}.`,
        chart: { type: 'line', values: followXeqt(w52, cur).map((v, i) => w52[i].cad - v), ends: [`${date(w52[0].d)} · even`, `Now · ${money(diff, cur, { sign: true })}`] },
    });

    const ms = periods(weeks, cur, 7), up = ms.filter(m => m.v > 0).length, bm = ms.reduce((a, m) => (m.v > a.v ? m : a));
    add({
        id: 'months', title: `${up} of ${ms.length} months were up`, href: '#/growth', score: 42,
        text: `The best was ${month(bm.d)}: ${money(bm.v, cur, { sign: true })}.`,
        chart: { type: 'bars', values: ms.map(m => m.v), hot: [ms.indexOf(bm)], ends: [month(ms[0].d), month(ms.at(-1)!.d)] },
    });

    const run = streaks(steps).at(-1)!;
    if (run.n >= 2) add({
        id: 'streak', title: `${run.n} ${run.up ? 'up' : 'down'} weeks in a row`, href: '#/growth', score: 30 + run.n * 8,
        text: `${money(run.v, cur, { sign: true })} since the streak began.`, chart: { type: 'bars', values: tail(26), hot: Array.from({ length: Math.min(run.n, 26) }, (_, i) => Math.min(26, n) - 1 - i), ends: [start(steps.at(-26)?.d ?? steps[0].d), 'This week'] },
    });

    const cross = crossings(weeks, cur), c = cross.at(-1);
    if (c) add({
        id: 'cross', title: `${money(c.at)} took ${plural(c.weeks, 'week')}`, href: '#/growth', score: 38,
        text: `From the ${money(c.at - 50_000)} mark. You first crossed it on ${date(c.d)}.`,
        chart: { type: 'bars', values: cross.map(k => k.weeks), hot: [cross.length - 1], ends: [money(cross[0].at), money(c.at)] },
    });

    const pos = positions(data).filter(p => !isCash(p.t));
    add({
        id: 'top', title: `Three ETFs are ${pct(sum(pos.slice(0, 3).map(p => p.weight)), 0, false)} of your money`, href: '#/holdings', score: 44,
        text: `${pos.slice(0, 3).map(p => `${name(p.t)} ${pct(p.weight, 0, false)}`).join(', ')}. The other ${count(pos.length - 3)} share the rest.`,
        chart: { type: 'bars', values: pos.map(p => p.value), hot: [0, 1, 2], ends: ['Largest', 'Smallest'] },
    });

    const dSteps = days.slice(1).map((d, i) => d.cad - days[i].cad), big = dSteps.reduce((a, v, i) => (Math.abs(v) > Math.abs(dSteps[a]) ? i : a), 0);
    const m = dSteps.length ? movers(data, big, big + 1).list[0] : undefined;
    if (m) add({
        id: 'day', title: `Biggest day: ${money(dSteps[big], cur, { sign: true })}`, href: '#/growth', score: 46,
        text: `${date(days[big + 1].d)}, mostly ${name(m.t)} (${money(m.v, cur, { sign: true })}). Days are tracked since ${day(days[0].d)}.`,
        chart: { type: 'bars', values: dSteps, hot: [big], ends: [day(days[1].d), day(days.at(-1)!.d)] },
    });
    return out.sort((a, b) => b.score - a.score);
}
