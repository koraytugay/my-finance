import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { MONTHS } from './lib/format.ts';
import { Signed } from './signed.tsx';

export function useWidth() {
    const ref = useRef<HTMLDivElement>(null);
    const [w, setW] = useState(0);
    useLayoutEffect(() => {
        const o = new ResizeObserver(e => setW(Math.floor(e[0].contentRect.width)));
        o.observe(ref.current!);
        return () => o.disconnect();
    }, []);
    return [ref, w] as const;
}

/** Round axis values covering lo..hi. */
export function ticks(lo: number, hi: number, n = 5): number[] {
    if (hi <= lo) hi = lo + 1;
    const raw = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw));
    const s = [1, 2, 2.5, 5, 10].map(m => m * mag).find(m => m >= raw)!;
    const out = [];
    for (let k = Math.floor(lo / s); ; k++) { out.push(+(k * s).toPrecision(12)); if (k * s >= hi) return out; }
}

interface XTick { i: number; label: string }
/** Every month start; labels only where they fit. */
export function dateTicks(dates: string[], width: number): XTick[] {
    const all: XTick[] = [];
    dates.forEach((d, i) => {
        if (i && d.slice(0, 7) !== dates[i - 1].slice(0, 7)) all.push({ i, label: d.slice(5, 7) === '01' ? d.slice(0, 4) : MONTHS[+d.slice(5, 7) - 1] });
    });
    const every = [1, 2, 3, 6, 12].find(e => all.length / e <= width / 58) ?? 12;
    // Keep January (the year) among the labels that stay.
    const jan = Math.max(0, all.findIndex(t => /^\d/.test(t.label)));
    let last = -Infinity;
    return all.map((t, k) => {
        const fits = (k - jan) % every === 0 && (t.i - last) / dates.length * width >= 34;
        if (fits) last = t.i;
        return fits ? t : { i: t.i, label: '' };
    });
}
/** Lines between the labelled ones. */
function minor(ys: number[]): number[] {
    const s = ys[1] - ys[0], lead = +(s / 10 ** Math.floor(Math.log10(s))).toPrecision(2), parts = lead === 2 ? 4 : 5;
    return ys.slice(0, -1).flatMap(y => Array.from({ length: parts - 1 }, (_, k) => y + s * (k + 1) / parts));
}

export interface TipRow { color?: string; label: string; value: string }
export interface Tip { title: string; rows: TipRow[] }

const PAD = { l: 82, r: 16, t: 14, b: 26 };

/** Frame shared by the charts: axes, hover and arrow keys. Values show in a line above the chart, never over it; it shows the latest point when idle. */
function Plot({ n, height, ys, yFmt, xt, band, tip, label, children, padR = PAD.r }: {
    n: number; height: number; ys: number[]; yFmt: (v: number) => string; xt: (w: number) => XTick[]; band?: boolean; padR?: number;
    tip: (i: number) => Tip; label: string;
    children: (g: { x: (i: number) => number; y: (v: number) => number; w: number; l: number; on: number | null; bw: number }) => ComponentChildren;
}) {
    const [ref, w] = useWidth();
    const [on, setOn] = useState<number | null>(null);
    // On phones only as wide as the labels need; elsewhere always the same, so that nothing moves when the unit changes.
    const l = w < 560 ? Math.min(PAD.l, 14 + 7 * Math.max(...ys.map(v => yFmt(v).length))) : PAD.l;
    const pw = Math.max(1, w - l - padR), ph = height - PAD.t - PAD.b, lo = ys[0], hi = ys.at(-1)!;
    const bw = pw / n;
    const x = (i: number) => l + (band ? (i + .5) * bw : n > 1 ? i / (n - 1) * pw : pw / 2);
    const y = (v: number) => PAD.t + (hi - v) / (hi - lo) * ph;
    const at = on !== null && on < n ? on : null;
    const move = (e: PointerEvent) => {
        const px = e.clientX - ref.current!.getBoundingClientRect().left - l;
        setOn(Math.max(0, Math.min(n - 1, band ? Math.floor(px / bw) : Math.round(px / pw * (n - 1)))));
    };
    const key = (e: KeyboardEvent) => {
        const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (by) { e.preventDefault(); setOn(Math.max(0, Math.min(n - 1, (at ?? n) + by))); }
    };
    const t = n ? tip(at ?? n - 1) : null;
    return (<>
        {t && <div class="readout" role="status"><strong>{t.title}</strong>{t.rows.map(r => <span>{r.color && <i style={{ background: r.color }} />}<span>{r.label}</span> <b><Signed>{r.value}</Signed></b></span>)}</div>}
        <div class="plot" ref={ref} style={{ height }} tabIndex={0} role="group" aria-label={`${label}. Use the arrow keys to read values.`}
            onPointerMove={move} onPointerDown={move} onPointerLeave={() => setOn(null)} onKeyDown={key} onBlur={() => setOn(null)}>
            {w > 0 && n > 0 && <svg width={w} height={height} aria-hidden="true">
                {height >= 200 && minor(ys).map(v => <line x1={l} x2={w - padR} y1={y(v)} y2={y(v)} class="minor" />)}
                {xt(pw).map(k => { const px = x(k.i) - (band ? bw / 2 : 0); return <line x1={px} x2={px} y1={PAD.t} y2={height - PAD.b} class={k.label ? 'gridline' : 'minor'} />; })}
                {ys.map(v => <g><line x1={l} x2={w - padR} y1={y(v)} y2={y(v)} class={v === (ys.includes(0) ? 0 : lo) ? 'axis' : 'gridline'} /><text x={l - 8} y={y(v) + 4} text-anchor="end" class="side">{yFmt(v)}</text></g>)}
                <line x1={l} x2={l} y1={PAD.t} y2={height - PAD.b} class="axis" />
                {xt(pw).map(k => <text x={x(k.i)} y={height - 7} text-anchor="middle">{k.label}</text>)}
                {children({ x, y, w, l, on: at, bw })}
            </svg>}
        </div>
    </>
    );
}

export interface Series { name: string; color: string; values: (number | null)[]; area?: boolean; reference?: boolean; end?: string }

export function LineChart({ dates, series, yFmt, tip, height = 320, label, marks = [], zero, xTicks, fit = [] }: {
    dates: string[]; series: Series[]; yFmt: (v: number) => string; tip: (i: number) => Tip; height?: number; label: string;
    marks?: { i: number; label: string }[]; zero?: boolean; xTicks?: XTick[];
    /** Values the axis leaves room for, drawn or not. */ fit?: number[];
}) {
    const all = [...series.flatMap(s => s.values), ...fit].filter((v): v is number => v !== null);
    if (!all.length) return <p class="empty" style={{ height: `${height + 28}px` }}>Nothing to show for this range.</p>;
    const ys = ticks(Math.min(...all, zero ? 0 : Infinity), Math.max(...all, zero ? 0 : -Infinity), height < 220 ? 3 : 5);
    return (
        <Plot n={dates.length} height={height} ys={ys} yFmt={yFmt} xt={w => xTicks ?? dateTicks(dates, w)} tip={tip} label={label} padR={series.some(s => s.end) ? Math.max(62, ...series.map(s => 16 + (s.end?.length ?? 0) * 7)) : PAD.r}>
            {({ x, y, on }) => <>
                {series.map(s => {
                    const pts = s.values.map((v, i) => (v === null ? null : [x(i), y(v)] as const)).filter(p => p !== null);
                    if (!pts.length) return null;
                    const d = 'M' + pts.map(p => p.map(v => v.toFixed(1)).join(',')).join('L'), last = pts.at(-1)!;
                    const base = y(Math.min(Math.max(0, ys[0]), ys.at(-1)!));
                    return <g>
                        {s.area && <path d={`${d}L${last[0]},${base}L${pts[0][0]},${base}Z`} fill={s.color} opacity=".1" />}
                        <path d={d} fill="none" stroke={s.color} stroke-width="2" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray={s.reference ? '6 4' : undefined} />
                        {s.end && <text class="strong" x={last[0] + 8} y={last[1] + 4}>{s.end}</text>}
                    </g>;
                })}
                {marks.map(m => { const v = series[0].values[m.i]; return v === null ? null : <g><circle class="ring" cx={x(m.i)} cy={y(v)} r="4" fill={series[0].color} /><text class={`strong halo${v < 0 ? ' down' : ''}`} x={x(m.i) + (x(m.i) > 130 ? -9 : 9)} y={y(v) + 1} text-anchor={x(m.i) > 130 ? 'end' : 'start'}>{m.label}</text></g>; })}
                {on !== null && <>
                    <line x1={x(on)} x2={x(on)} y1={PAD.t} y2={height - PAD.b} class="cursor" />
                    {series.map(s => s.values[on] !== null && <circle class="ring" cx={x(on)} cy={y(s.values[on]!)} r="4.5" fill={s.color} />)}
                </>}
            </>}
        </Plot>
    );
}

/** Columns from zero: green up, red down (or one colour), with an optional average line. */
export function BarChart({ dates, values, yFmt, tip, height = 240, label, average, color, xTicks }: {
    dates: string[]; values: number[]; yFmt: (v: number) => string; tip: (i: number) => Tip; height?: number; label: string;
    average?: number; color?: string; xTicks?: XTick[];
}) {
    if (!values.length) return <p class="empty" style={{ height: `${height + 28}px` }}>Nothing to show for this range.</p>;
    const ys = ticks(Math.min(0, ...values), Math.max(0, ...values), 4);
    return (
        <Plot n={values.length} height={height} ys={ys} yFmt={yFmt} xt={w => xTicks ?? dateTicks(dates, w)} band tip={tip} label={label}>
            {({ x, y, w, l, on, bw }) => {
                const b = Math.min(24, Math.max(1.5, bw - 2)), r = Math.min(4, b / 2);
                return <>
                    {values.map((v, i) => {
                        const h = Math.abs(y(v) - y(0)), q = Math.min(r, h), s = v < 0 ? 1 : -1, x0 = x(i) - b / 2, y0 = y(0);
                        return <path opacity={on === null || on === i ? 1 : .45} fill={color ?? (v < 0 ? 'var(--down)' : 'var(--up)')}
                            d={`M${x0},${y0}v${s * (h - q)}q0,${s * q} ${q},${s * q}h${b - 2 * q}q${q},0 ${q},${-s * q}v${-s * (h - q)}z`} />;
                    })}
                    {average !== undefined && <line x1={l} x2={w - PAD.r} y1={y(average)} y2={y(average)} class="reference" />}
                </>;
            }}
        </Plot>
    );
}

/** Shares of a whole over time, 0–100%, with a gap between the bands. */
export function ShareChart({ dates, series, tip, height = 340, label }: { dates: string[]; series: { name: string; color: string; values: number[] }[]; tip: (i: number) => Tip; height?: number; label: string }) {
    return (
        <Plot n={dates.length} height={height} ys={[0, 25, 50, 75, 100]} yFmt={v => `${v}%`} xt={w => dateTicks(dates, w)} tip={tip} label={label}>
            {({ x, y, on }) => {
                const base = dates.map(() => 0);
                return <>
                    {series.map(s => {
                        const lo = [...base];
                        s.values.forEach((v, i) => { base[i] += v; });
                        const top = base.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`), bottom = lo.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).reverse();
                        return <><path d={`M${top.join('L')}L${bottom.join('L')}Z`} fill={s.color} /><path d={`M${bottom.join('L')}`} fill="none" stroke="var(--surface)" stroke-width="2" /></>;
                    })}
                    {on !== null && <line x1={x(on)} x2={x(on)} y1={PAD.t} y2={height - PAD.b} class="cursor cursor--dark" />}
                </>;
            }}
        </Plot>
    );
}

/** The small line in a table row. */
export function Spark({ values, w = 120, h = 36 }: { values: number[]; w?: number; h?: number }) {
    const lo = Math.min(...values), span = Math.max(...values) - lo || 1;
    const p = values.map((v, i) => `${(3 + i / Math.max(1, values.length - 1) * (w - 6)).toFixed(1)},${(h - 3 - (v - lo) / span * (h - 6)).toFixed(1)}`);
    return <svg class="spark" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true"><path d={`M${p.join('L')}`} fill="none" stroke="var(--c1)" stroke-width="1.75" stroke-linejoin="round" /></svg>;
}

export interface CardData { type: 'line' | 'bars'; values: number[]; hot?: number[]; /** The days or hours of a line that is still filling up, with where each value is, 0–1. Uses the whole height, however small the change. */ marks?: { x: number; label: string }[]; x?: number[]; /** XEQT, at the same places. */ other?: (number | null)[]; /** What the left and right ends are. */ ends: [string, string] }
/** The chart that fills the bottom of an insight card, edge to edge. A dashed line marks where a line started. */
export function CardChart({ type, values, hot = [], marks, x, other = [], ends }: CardData) {
    const known = other.filter(v => v !== null), all = [...values, ...known, ...(type === 'bars' ? [0] : [])], low = Math.min(...all), high = Math.max(...all);
    // Except when it fills up, a line covers at least 1% of its value, so a tiny change looks tiny.
    const extra = type === 'line' && !(marks && high > low) ? Math.max(0, Math.abs(high) / 100 - (high - low)) / 2 : 0, lo = low - extra, hi = high + extra, span = hi - lo || 1;
    const y = (v: number) => 4 + (hi - v) / span * 92, n = values.length, bw = 88 / n;
    // Room on both sides, also for the first and last labels under their lines.
    const inset = (p: number) => 6 + p * 88, at = (i: number) => inset(x ? x[i] : i / Math.max(1, n - 1));
    const rule = (kind: string, x1: number, y1: number, x2: number, y2: number) => <line x1={x1} x2={x2} y1={y1} y2={y2} class={kind} vector-effect="non-scaling-stroke" />;
    const path = (vs: (number | null)[]) => vs.flatMap((v, i) => (v === null ? [] : [`${at(i).toFixed(2)},${y(v).toFixed(2)}`])).join('L'), line = path(values);
    return <div class={`cardchart cardchart--${type}${marks ? ' cardchart--marks' : ''}`} aria-hidden="true">
        {known.length > 1 && <span class="cardchart__other"><i />XEQT</span>}
        <svg preserveAspectRatio="none" viewBox="0 0 100 100">
            {[4, 27, 50, 73].map(v => rule('gridline', 6, v, 94, v))}
            {type === 'line' && (marks?.map(m => m.x) ?? [.25, .5, .75, 1]).map(p => rule('gridline', inset(p), 0, inset(p), 100))}
            {type === 'line' ? <>
            <line x1="6" x2="94" y1={y(values[0])} y2={y(values[0])} stroke="var(--ref)" stroke-opacity=".45" stroke-dasharray="3 4" vector-effect="non-scaling-stroke" />
            {known.length > 1 && <path d={`M${path(other)}`} fill="none" stroke="var(--c2)" stroke-width="1.75" stroke-linejoin="round" vector-effect="non-scaling-stroke" />}
            <path d={`M${line}`} fill="none" stroke="var(--c1)" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
            {marks && <path d={`M${at(n - 1).toFixed(2)},${y(values[n - 1]).toFixed(2)}h0`} fill="none" stroke="var(--c1)" stroke-width="7" stroke-linecap="round" vector-effect="non-scaling-stroke" />}
        </> : <>
            {values.map((v, i) => <rect x={6 + i * bw + bw * .1} width={bw * .8} y={Math.min(y(v), y(0))} height={Math.max(1, Math.abs(y(v) - y(0)))} fill={!hot.includes(i) ? 'var(--quiet)' : v < 0 ? 'var(--down)' : 'var(--c1)'} />)}
        </>}
            {rule('cardaxis', 6, 0, 6, 100)}{rule('cardaxis', 6, type === 'bars' ? y(0) : 100, 94, type === 'bars' ? y(0) : 100)}
        </svg>
        {marks && <div class="cardchart__marks">{marks.map(m => <span style={{ left: `${inset(m.x)}%` }}>{m.label}</span>)}</div>}
        <div class="cardchart__ends"><span><Signed>{ends[0]}</Signed></span><span><Signed>{ends[1]}</Signed></span></div>
    </div>;
}
