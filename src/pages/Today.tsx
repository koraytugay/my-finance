import { useState } from 'preact/hooks';
import type { Data } from '../types.ts';
import { activity, dayIndex, isCash, movers, positions, type Activity } from '../lib/calc.ts';
import { count, date, day, money, name, short, weekday } from '../lib/format.ts';
import { insights } from '../lib/insights.ts';
import { LineChart } from '../charts.tsx';
import { Bars, Choice, Insights, Panel } from '../ui.tsx';

export const holdingHref = (t: string) => `#/holdings/${encodeURIComponent(t)}`;

export function ActivityList({ list }: { list: Activity[] }) {
    if (!list.length) return <p class="empty">No changes yet.</p>;
    return <ul class="activity">{list.map((a, i) => <li>
        <span class="activity__date muted small">{a.d !== list[i - 1]?.d ? day(a.d) : ''}</span>
        <span class="activity__what"><span>{a.kind === 'cash' ? `Cash ${a.n > 0 ? 'up' : 'down'}`
            : <>{{ bought: 'Bought', sold: 'Sold', moved: 'Moved' }[a.kind]} {count(a.n)} <a class="link" href={holdingHref(a.t)}>{name(a.t)}</a></>}</span>
            <small class="muted">{a.where}</small></span>
        <span class="num">{a.kind === 'cash' ? money(a.value, 'CAD', { sign: true }) : money(Math.abs(a.value))}</span>
    </li>)}</ul>;
}

export function Today({ data }: { data: Data }) {
    const [span, setSpan] = useState<'day' | 'week' | 'month' | 'all'>('week');
    const [more, setMore] = useState(false), [all, setAll] = useState(false), found = insights(data);
    const { weeks, days } = data, now = weeks.at(-1)!, prev = weeks.at(-2)!, today = days.at(-1)!;
    // From the last weekly record of the week or month before.
    const base = span === 'week' ? prev : span === 'month' ? weeks.findLast(w => w.d.slice(0, 7) < now.d.slice(0, 7)) ?? weeks[0] : null;
    const end = days.length - 1, from = base ? dayIndex(data, base.d) : span === 'day' ? Math.max(0, end - 1) : 0, mv = movers(data, from, end, base?.cad);
    const top = mv.list.slice(0, 7), rest = mv.list.slice(7).reduce((s, r) => s + r.v, 0);
    const rows = [
        ...top.map(r => ({ label: name(r.t), v: r.v, text: money(r.v, 'CAD', { sign: true }), href: holdingHref(r.t) })),
        // Shown at $0 too, so that little moves when the period changes.
        ...(mv.list.length > 7 ? [{ label: `${mv.list.length - 7} others`, v: rest, text: money(rest, 'CAD', { sign: true }) }] : []),
        { label: 'Cash & trades', v: mv.other, text: money(mv.other, 'CAD', { sign: true }) },
    ];
    const acts = activity(data.changes), still = positions(data).filter(p => !isCash(p.t) && !mv.list.some(r => r.t === p.t)).length;
    return (
        <main class="page">
            <section class="hero">
                <div><p class="muted">{weekday(today.d)}</p><h1 class="hero__value">{money(now.cad)}</h1><p class="hero__usd">{money(now.usd, 'USD')}</p></div>
            </section>
            <div><Insights list={all ? found : found.slice(0, 6)} /><button type="button" class="text-btn small" onClick={() => setAll(!all)}>{all ? 'Show fewer insights' : `Show all ${found.length} insights`}</button></div>
            <Panel title="Day by day" note={`Every synced day since ${date(days[0].d)}`} table={{ head: ['Day', 'CAD', 'USD'], rows: days.map(d => [date(d.d), money(d.cad), money(d.usd, 'USD')]).reverse() }}>
                <LineChart label="Net worth by day" dates={days.map(d => d.d)} height={260} yFmt={v => short(v)} series={[{ name: 'Net worth', color: 'var(--c1)', values: days.map(d => d.cad), end: short(today.cad) }]}
                    tip={i => ({ title: date(days[i].d), rows: [{ label: 'Net worth', value: money(days[i].cad) }, { label: 'In USD', value: money(days[i].usd, 'USD') }, { label: 'Change', value: i ? money(days[i].cad - days[i - 1].cad, 'CAD', { sign: true }) : '–' }] })} />
            </Panel>
            <div class="columns">
                <Panel title="What moved it" note={`${money(mv.total, 'CAD', { sign: true })} since ${day(days[from].d)}`}>
                    <div class="above"><Choice label="Period" value={span} onChange={setSpan} options={[['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['all', `Since ${day(days[0].d)}`]]} /></div>
                    <div class="moved"><Bars signed rows={rows} />{still > 0 && mv.list.length < 7 && <p class="muted small">{mv.list.length ? 'The other ' : ''}{still} ETFs didn't change price.</p>}</div>
                </Panel>
                <Panel title="Recent changes" flush note="Shares and cash, from your sheet">
                    <ActivityList list={more ? acts : acts.slice(0, 9)} />
                    {acts.length > 9 && <button type="button" class="more" onClick={() => setMore(!more)}>{more ? 'Show fewer' : `Show all ${acts.length}`}</button>}
                </Panel>
            </div>
        </main>
    );
}
