import type { Currency, Data } from '../types.ts';
import { drawdown, followXeqt, highs, periods, range, sum, summary, val, weekly, years, type Step } from '../lib/calc.ts';
import { date, money, MONTHS, month, pct } from '../lib/format.ts';
import type { Route } from '../lib/router.ts';
import { BarChart, LineChart } from '../charts.tsx';
import { Delta, Panel, Stat } from '../ui.tsx';
import { Signed } from '../signed.tsx';
import { Controls, useView, type View } from '../view.tsx';

const both = (v: number, p: number, cur: Currency) => `${money(v, cur, { sign: true })} (${pct(p)})`;
const axis = (view: View, digits = 0) => (n: number) => (view.u === 'pct' ? pct(n, digits) : money(n, view.c));

function NetWorth({ data, first }: { data: Data; first: Partial<View> }) {
    const [view, set] = useView('networth', first), { c: cur, x: vs } = view, isPct = view.u === 'pct';
    const ws = range(data.weeks, view.r), dates = ws.map(w => w.d), v = ws.map(w => val(w, cur)), x = followXeqt(ws, cur), base = v[0], end = v.at(-1)!;
    const show = (n: number) => (isPct ? (n / base - 1) * 100 : n), label = view.r === 'all' ? `Since ${month(dates[0].slice(0, 7))}` : view.r === '52w' ? 'Over 52 weeks' : `In ${view.r}`;
    return (
        <Panel title="Net worth" note={vs ? `XEQT alone: if your ${money(base, cur)} had only followed XEQT` : `From ${money(base, cur)} to ${money(end, cur)}`} side={<Controls view={view} set={set} years={years(data.weeks)} xeqt />}
            table={{ head: ['Week', 'Net worth', 'Growth', 'XEQT'], rows: ws.map((w, i) => [date(w.d), money(v[i], cur), both(v[i] - base, (v[i] / base - 1) * 100, cur), money(x[i], cur)]).reverse() }}>
            {/* Always there, so that nothing moves when XEQT is switched on. */}
            <div class={`stats stats--fixed stats--chart${vs ? '' : ' stats--one'}`}>
                <Stat label={label} value={money(end - base, cur, { sign: true })} sub={pct((end / base - 1) * 100)} v={end - base} />
                <Stat label="XEQT alone" value={money(x.at(-1)! - base, cur, { sign: true })} sub={pct((x.at(-1)! / base - 1) * 100)} />
                <Stat label="Difference" value={money(end - x.at(-1)!, cur, { sign: true })} v={end - x.at(-1)!} />
            </div>
            <LineChart label="Net worth by week" height={400} fit={x.map(show)} dates={dates} yFmt={axis(view)} series={[{ name: 'You', color: 'var(--c1)', values: v.map(show), end: 'You' }, ...(vs ? [{ name: 'XEQT', color: 'var(--ref)', values: x.map(show), reference: true, end: 'XEQT' }] : [])]}
                tip={i => ({ title: date(dates[i]), rows: [{ color: 'var(--c1)', label: 'Net worth', value: money(v[i], cur) }, { label: 'Growth', value: both(v[i] - base, (v[i] / base - 1) * 100, cur) }, ...(vs ? [{ color: 'var(--ref)', label: 'XEQT', value: money(x[i], cur) }] : [])] })} />
        </Panel>
    );
}

const TRACKING: Record<string, [title: string, then: string, change: string]> = {
    '52w': ['52-Week Performance Tracking', 'Net worth 52 weeks ago', 'Change in 52 weeks'],
    year: ['Year to Date', 'Net worth at the start', 'Change this year'],
    all: ['All-Time Wealth & Growth', 'Net worth at the start', 'Change all-time'],
};
function Tracking({ data }: { data: Data }) {
    const [all, year, w52] = summary(data.weeks, 'CAD');
    return <div class="thirds">{([['52w', w52], ['year', year], ['all', all]] as const).map(([k, s]) => {
        const [title, then, change] = TRACKING[k];
        return <Panel title={title} note={`Since ${date(s.from)}`}><dl class="kv">
            <div><dt>Net worth now</dt><dd>{money(s.now)}</dd></div>
            <div><dt>{then}</dt><dd>{money(s.start)}</dd></div>
            <div><dt>{change}</dt><dd><Delta v={s.v}>{money(s.v, 'CAD', { sign: true })}</Delta></dd></div>
            <div><dt>Return</dt><dd><Delta v={s.v}>{pct(s.p, 2)}</Delta></dd></div>
            <div><dt>Average a month</dt><dd>{s.monthly === null ? '–' : <Delta v={s.v}>{money(s.monthly, 'CAD', { sign: true })}</Delta>}</dd></div>
            <div><dt>Peak net worth</dt><dd>{money(s.peak)}</dd></div>
        </dl></Panel>;
    })}</div>;
}

function Months({ data }: { data: Data }) {
    const [view, set] = useView('months'), { c: cur, x: vs, g: gains } = view, isPct = view.u === 'pct';
    const get = (s: Step) => (gains ? (isPct ? s.xp : s.xv) : isPct ? s.p - (vs ? s.xp : 0) : s.v - (vs ? s.xv : 0));
    const ms = new Map(periods(data.weeks, cur, 7).map(s => [s.d, s])), ys = periods(data.weeks, cur, 4).reverse(), top = (l: Step[]) => Math.max(...l.map(s => Math.abs(get(s)))), max = top([...ms.values()]), yearMax = top(ys);
    const cell = (s: Step | undefined, year = false) => {
        if (!s) return <td class="heat heat--none" />;
        const v = get(s), flat = Math.abs(v) < (isPct ? .05 : .5), a = flat ? 0 : 6 + Math.abs(v) / (year ? yearMax : max) * 22;
        return <td class="heat" title={`${s.d.length === 7 ? month(s.d) : s.d}: you ${both(s.v, s.p, cur)}, XEQT ${both(s.xv, s.xp, cur)}`}
            style={{ background: `color-mix(in srgb, var(${v < 0 ? '--down' : '--up'}) ${a}%, var(--surface))` }}><Signed>{isPct ? pct(v) : money(v, cur, { sign: true })}</Signed></td>;
    };
    return <Panel title="Months" note={gains ? 'What XEQT alone would have gained on the same money' : vs ? 'Your growth minus what XEQT would have gained' : 'Your growth'} side={<Controls view={view} set={set} xeqt gains />}><div class="scroll"><table class="heatmap"><thead><tr><th />{MONTHS.map(m => <th>{m}</th>)}<th>Year</th></tr></thead>
        <tbody>{ys.map(y => <tr><th>{y.d}</th>{MONTHS.map((_, i) => cell(ms.get(`${y.d}-${String(i + 1).padStart(2, '0')}`)))}{cell(y, true)}</tr>)}</tbody></table></div></Panel>;
}

function WeeksVsXeqt({ data }: { data: Data }) {
    const [view, set] = useView('weeks-xeqt', {}, { r: '52w', u: 'pct' }), { c: cur } = view, isPct = view.u === 'pct';
    const steps = weekly(range(data.weeks, view.r), cur), p = steps.map(s => s.p - s.xp), v = steps.map(s => s.v - s.xv), bars = isPct ? p : v;
    const avg = sum(bars) / bars.length, beat = p.filter(b => b > 0).length;
    return <Panel title="Weekly Performance vs XEQT" note={`Beat XEQT in ${beat} of ${bars.length} weeks (${pct(beat / bars.length * 100, 0, false)}). Average ${isPct ? pct(avg, 2) : money(avg, cur, { sign: true })} a week.`} side={<Controls view={view} set={set} years={years(data.weeks)} />}
        table={{ head: ['Week', 'Difference', 'You', 'XEQT'], rows: steps.map((s, i) => [date(s.d), both(v[i], p[i], cur), pct(s.p, 2), pct(s.xp, 2)]).reverse() }}>
        <BarChart label="Difference from XEQT by week" height={280} dates={steps.map(s => s.d)} values={bars} yFmt={axis(view, 1)} average={avg}
            tip={i => ({ title: date(steps[i].d), rows: [{ label: 'Difference', value: `${money(v[i], cur, { sign: true })} (${pct(p[i], 2)})` }, { label: 'You', value: pct(steps[i].p, 2) }, { label: 'XEQT', value: pct(steps[i].xp, 2) }] })} />
    </Panel>;
}

function Weeks({ data }: { data: Data }) {
    const [view, set] = useView('weeks'), { c: cur } = view, isPct = view.u === 'pct';
    const steps = weekly(range(data.weeks, view.r), cur), bars = steps.map(s => (isPct ? s.p : s.v)), avg = sum(bars) / bars.length;
    return <Panel title="Weekly Net Worth Change" note={`${bars.filter(b => b > 0).length} of ${bars.length} weeks were up. Average ${isPct ? pct(avg, 2) : money(avg, cur, { sign: true })}.`} side={<Controls view={view} set={set} years={years(data.weeks)} />}
        table={{ head: ['Week', 'Change', 'Net worth'], rows: steps.map((s, i) => [date(s.d), both(s.v, s.p, cur), money(val(range(data.weeks, view.r)[i + 1], cur), cur)]).reverse() }}>
        <BarChart label="Change by week" height={280} dates={steps.map(s => s.d)} values={bars} yFmt={axis(view)} average={avg}
            tip={i => ({ title: date(steps[i].d), rows: [{ label: 'Change', value: both(steps[i].v, steps[i].p, cur) }, { label: 'Net worth', value: money(val(range(data.weeks, view.r)[i + 1], cur), cur) }] })} />
    </Panel>;
}

function BelowHigh({ data }: { data: Data }) {
    const [view, set] = useView('below'), { c: cur } = view, isPct = view.u === 'pct', ws = range(data.weeks, view.r);
    // Against the high of the whole history, then cut to the range.
    const dd = drawdown(data.weeks, cur).filter(d => d.d >= ws[0].d && d.d <= ws.at(-1)!.d), dv = dd.map(d => (isPct ? d.p : d.v)), deep = dv.indexOf(Math.min(...dv)), fmt = axis(view, 1);
    return <Panel title="Below the high" side={<Controls view={view} set={set} years={years(data.weeks)} />}
        table={{ head: ['Week', 'Below the high', 'High'], rows: dd.map(d => [date(d.d), both(d.v, d.p, cur), money(d.peak, cur)]).reverse() }}>
        <LineChart label="Distance below the all-time high" height={280} zero dates={dd.map(d => d.d)} yFmt={fmt} series={[{ name: 'Below the high', color: 'var(--down)', values: dv, area: true }]}
            marks={dv[deep] < 0 ? [{ i: deep, label: fmt(dv[deep]) }] : []}
            tip={i => ({ title: date(dd[i].d), rows: [{ label: 'Below the high', value: both(dd[i].v, dd[i].p, cur) }, { label: 'High', value: `${money(dd[i].peak, cur)} on ${date(dd[i].peakDate)}` }] })} />
    </Panel>;
}

function Highs({ data }: { data: Data }) {
    const [view, set] = useView('highs'), { c: cur } = view, isPct = view.u === 'pct', ws = range(data.weeks, view.r);
    const hs = highs(data.weeks, cur).filter(h => h.d > ws[0].d && h.d <= ws.at(-1)!.d), hv = hs.map(h => (isPct ? h.upPct : h.up)), avg = sum(hv) / (hv.length || 1);
    return <Panel title="All-time highs" note={`${hs.length} new highs; each bar is the jump from the one before. Average ${isPct ? pct(avg, 2) : money(avg, cur, { sign: true })}.`} side={<Controls view={view} set={set} years={years(data.weeks)} />}
        table={{ head: ['Week', 'New high', 'Jump'], rows: hs.map(h => [date(h.d), money(h.v, cur), both(h.up, h.upPct, cur)]).reverse() }}>
        <BarChart label="Jump at each all-time high" height={280} color="var(--c1)" dates={hs.map(h => h.d)} values={hv} yFmt={axis(view, 1)} average={avg}
            tip={i => ({ title: date(hs[i].d), rows: [{ label: 'New high', value: money(hs[i].v, cur) }, { label: 'Jump', value: both(hs[i].up, hs[i].upPct, cur) }] })} />
    </Panel>;
}

export function Growth({ data, route }: { data: Data; route: Route }) {
    // Links from Today can open the first chart in a given view.
    const q = route.query, r = q.get('r'), c = q.get('c'), first: Partial<View> = { ...(r && { r }), ...(c && { c: c as Currency }), ...(q.get('x') && { x: true }) };
    return <main class="page"><NetWorth key={q.toString()} data={data} first={first} /><Tracking data={data} /><WeeksVsXeqt data={data} /><Weeks data={data} /><Months data={data} /><BelowHigh data={data} /><Highs data={data} /></main>;
}
