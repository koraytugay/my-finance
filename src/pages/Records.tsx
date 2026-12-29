import type { Data } from '../types.ts';
import { range, rolling52, val, weekly, years, yearTable, type Window52 } from '../lib/calc.ts';
import { date, money, MONTHS, pct, short } from '../lib/format.ts';
import { LineChart } from '../charts.tsx';
import { Delta, Legend, Panel } from '../ui.tsx';
import { Controls, useView } from '../view.tsx';

function Rolling({ data }: { data: Data }) {
    const [view, set] = useView('rolling', {}), cur = view.c, isPct = view.u === 'pct', r = rolling52(data.weeks, cur, isPct ? 'p' : 'v');
    if (!r) return null;
    const list: [string, string, Window52][] = [['Best', 'var(--c3)', r.best], ['Worst', 'var(--c2)', r.worst], ['Latest', 'var(--c1)', r.now]];
    const at = (w: Window52, i: number) => (isPct ? (w.path[i] / w.start - 1) * 100 : w.path[i] - w.start), show = (v: number) => (isPct ? pct(v) : money(v, cur, { sign: true }));
    return <Panel title="Best and worst 52 weeks" note={`Out of ${r.count} stretches of 52 weeks`} side={<Controls view={view} set={set} />}>
        <LineChart label="Growth within each 52 weeks" height={320} zero dates={Array(53).fill('')} yFmt={v => (isPct ? pct(v, 0) : short(v, cur))} xTicks={Array.from({ length: 14 }, (_, i) => ({ i: i * 4, label: i % 2 ? '' : i ? `Week ${i * 4}` : 'Start' }))}
            series={list.map(([name, color, w]) => ({ name, color, values: w.path.map((_, i) => at(w, i)) }))}
            tip={i => ({ title: `Week ${i}`, rows: list.map(([label, color, w]) => ({ color, label, value: show(at(w, i)) })) })} />
        <div class="scroll"><table class="rolling"><thead><tr><th /><th>When</th><th>From</th><th>To</th><th>Growth</th><th>%</th><th>Weeks up</th></tr></thead>
            <tbody>{list.map(([name, color, w]) => <tr><td><Legend items={[{ name, color }]} /></td><td>{date(w.from)} – {date(w.to)}</td><td>{money(w.start, cur)}</td><td>{money(w.end, cur)}</td><td><Delta v={w.v}>{money(w.v, cur, { sign: true })}</Delta></td><td><Delta v={w.v}>{pct(w.p)}</Delta></td><td>{w.up} of 52</td></tr>)}</tbody></table></div>
    </Panel>;
}

export function Records({ data }: { data: Data }) {
    const { weeks } = data, ys = years(weeks), colors = ['var(--c3)', 'var(--c2)', 'var(--c1)'], sorted = weekly(weeks, 'CAD').sort((a, b) => b.v - a.v);
    // Each year on one January–December axis, from the last week of the year before.
    const slot = (d: string) => Math.min(52, Math.ceil(((Date.parse(d) - Date.parse(`${d.slice(0, 4)}-01-01`)) / 864e5 + 1) / 7));
    const shown = ys.slice(-3), series = shown.map((y, k) => {
        const ws = range(weeks, y), values: (number | null)[] = Array(53).fill(null);
        ws.forEach((w, i) => { values[i === 0 && !w.d.startsWith(y) ? 0 : slot(w.d)] = val(w, 'CAD') - ws[0].cad; });
        return { name: y, color: colors[k + 3 - shown.length], values };
    });
    const start = data.weeks[0].d;
    return (
        <main class="page">
            <Panel title="Year against year" note={`Growth since January 1. ${start.slice(0, 4)} starts on ${date(start)}.`}>
                <LineChart label="Growth by year" height={380} zero dates={Array(53).fill('')} yFmt={v => short(v)} series={series} xTicks={MONTHS.map((m, i) => ({ i: i * 4.345 + 1, label: i % 2 ? '' : m }))}
                    tip={i => ({ title: `Week ${i}`, rows: series.map(s => ({ color: s.color, label: s.name, value: s.values[i] === null ? '–' : money(s.values[i]!, 'CAD', { sign: true }) })) })} />
            </Panel>
            <Panel title="Year by year" flush note="The largest fall is measured from the all-time high at that point"><div class="scroll"><table>
                <thead><tr><th>Year</th><th>Start</th><th>End</th><th>Growth</th><th>%</th><th>Peak</th><th>Largest fall</th><th>%</th></tr></thead>
                <tbody>{yearTable(weeks, 'CAD').reverse().map(y => <tr><td><strong>{y.d}</strong> <span class="muted small">{y.weeks} weeks</span></td><td>{money(y.start)}</td><td>{money(y.end)}</td><td><Delta v={y.v}><strong>{money(y.v, 'CAD', { sign: true })}</strong></Delta></td><td><Delta v={y.v}>{pct(y.p)}</Delta></td><td>{money(y.peak)}</td><td><Delta v={y.fall}>{money(y.fall)}</Delta></td><td><Delta v={y.fall}>{pct(y.fallPct)}</Delta></td></tr>)}</tbody>
            </table></div></Panel>
            <Rolling data={data} />
            <Panel title="Biggest weekly moves" flush><table>
                <thead><tr><th>Week</th><th>Change</th><th>%</th></tr></thead>
                <tbody>{[...sorted.slice(0, 3), ...sorted.slice(-3).reverse()].map(s => <tr><td>{date(s.d)}</td><td><Delta v={s.v}><strong>{money(s.v, 'CAD', { sign: true })}</strong></Delta></td><td><Delta v={s.v}>{pct(s.p)}</Delta></td></tr>)}</tbody>
            </table></Panel>
        </main>
    );
}
