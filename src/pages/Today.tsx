import { useState } from 'preact/hooks';
import type { Data } from '../types.ts';
import { activity, dayIndex, fixedOn, isCash, movers, positions, priceMove, sortBy, sum, type Activity } from '../lib/calc.ts';
import { count, date, day, money, name, pct, weekday } from '../lib/format.ts';
import { insights } from '../lib/insights.ts';
import { LineChart } from '../charts.tsx';
import { Signed } from '../signed.tsx';
import { Bars, Choice, Insights, Panel } from '../ui.tsx';

export const holdingHref = (t: string) => `#/holdings/${encodeURIComponent(t)}`;

export function ActivityList({ list }: { list: Activity[] }) {
    if (!list.length) return <p class="empty">No changes yet.</p>;
    return <ul class="activity">{list.map((a, i) => <li>
        <span class="activity__date muted small">{a.d !== list[i - 1]?.d ? day(a.d) : ''}</span>
        <span class="activity__what"><span>{a.kind === 'cash' ? `Cash ${a.n > 0 ? 'up' : 'down'}`
            : <>{{ bought: 'Bought', sold: 'Sold', moved: 'Moved' }[a.kind]} {count(a.n)} <a class="link" href={holdingHref(a.t)}>{name(a.t)}</a></>}</span>
            <small class="muted">{a.where}</small></span>
        <span class="num"><Signed>{a.kind === 'cash' ? money(a.value, 'CAD', { sign: true }) : money(Math.abs(a.value))}</Signed></span>
    </li>)}</ul>;
}

export function Today({ data }: { data: Data }) {
    const [span, setSpan] = useState<'day' | 'week' | 'month' | 'all'>('day');
    // Without one, the largest moves come first, up or down. Clicks on a header: highest first, lowest first, back to none.
    const [sort, setSort] = useState<{ k: 'v' | 'p'; asc: boolean } | null>(null);
    const [more, setMore] = useState(false), [all, setAll] = useState(false), found = insights(data);
    const { weeks, days } = data, now = weeks.at(-1)!, prev = weeks.at(-2)!, today = days.at(-1)!;
    const end = days.length - 1, moves = (p: typeof span) => {
        // Week and Month start at the last weekly record before them.
        const base = p === 'week' ? prev : p === 'month' ? weeks.findLast(w => w.d.slice(0, 7) < now.d.slice(0, 7)) ?? weeks[0] : null;
        const from = base ? dayIndex(data, base.d) : p === 'day' ? Math.max(0, end - 1) : 0, mv = movers(data, from, end, base?.cad);
        // Also the ETFs that didn't move. One bought during the period is left out: it counts under trades.
        const still = positions(data).filter(h => !isCash(h.t) && data.tickers[h.t].shares[from] && !mv.list.some(m => m.t === h.t)).map(h => ({ t: h.t, v: 0 }));
        const fixed = fixedOn(data, from);
        // Cash is measured against the fixed income at the start, which it is part of.
        const rows = [...[...mv.list, ...still].map(m => ({ label: name(m.t), v: m.v, p: priceMove(data, m.t, from, end), href: holdingHref(m.t) as string | undefined })), { label: 'Cash', v: mv.other, p: fixed ? mv.other / fixed * 100 : null, href: undefined }];
        const sorted = sort ? sortBy(rows, r => r[sort.k], sort.asc) : sortBy(rows, r => Math.abs(r.v), false), start = days[end].cad - mv.total;
        return [{ label: 'Net change', v: sum(rows.map(r => r.v)), p: start ? mv.total / start * 100 : null, href: undefined, total: true }, ...sorted]
            .map(m => ({ ...m, text: money(m.v, 'CAD', { sign: true }), pct: m.p === null ? '–' : pct(m.p, 2) }));
    };
    const header = (k: 'v' | 'p', label: string) => <button type="button" onClick={() => setSort(sort?.k !== k ? { k, asc: false } : sort.asc ? null : { k, asc: true })}>{label}{sort?.k === k ? (sort.asc ? ' ↑' : ' ↓') : ''}</button>;
    // The height of the longest list and its header (21px rows, 11px apart), so that nothing moves when the period changes.
    const longest = Math.max(...(['day', 'week', 'month', 'all'] as const).map(p => moves(p).length));
    const acts = activity(data.changes);
    return (
        <main class="page">
            <section class="hero">
                <div><p class="muted">{weekday(today.d)}</p><h1 class="hero__value">{money(now.cad)}</h1><p class="hero__usd">{money(now.usd, 'USD')}</p></div>
            </section>
            <div><Insights list={all ? found : found.slice(0, 6)} /><button type="button" class="text-btn small" onClick={() => setAll(!all)}>{all ? 'Show fewer insights' : `Show all ${found.length} insights`}</button></div>
            <Panel title="Day by day" note={`Every synced day since ${date(days[0].d)}`} table={{ head: ['Day', 'CAD', 'USD'], rows: days.map(d => [date(d.d), money(d.cad), money(d.usd, 'USD')]).reverse() }}>
                <LineChart label="Net worth by day" dates={days.map(d => d.d)} height={260} yFmt={v => money(v)} series={[{ name: 'Net worth', color: 'var(--c1)', values: days.map(d => d.cad), end: money(today.cad) }]}
                    tip={i => ({ title: date(days[i].d), rows: [{ label: 'Net worth', value: money(days[i].cad) }, { label: 'In USD', value: money(days[i].usd, 'USD') }, { label: 'Change', value: i ? money(days[i].cad - days[i - 1].cad, 'CAD', { sign: true }) : '–' }] })} />
            </Panel>
            <div class="columns">
                <Panel title="What moved it"
                    side={<Choice label="Period" value={span} onChange={setSpan} options={[['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['all', `Since ${day(days[0].d)}`]]} />}>
                    <div style={{ minHeight: `${(longest + 1) * 32 - 11}px` }}><Bars signed head={[header('v', 'Value'), header('p', 'Percentage')]} rows={moves(span)} /></div>
                </Panel>
                <Panel title="Recent changes" flush note="Shares and cash, from your sheet">
                    <ActivityList list={more ? acts : acts.slice(0, 13)} />
                    {acts.length > 13 && <button type="button" class="more" onClick={() => setMore(!more)}>{more ? 'Show fewer' : `Show all ${acts.length}`}</button>}
                </Panel>
            </div>
        </main>
    );
}
