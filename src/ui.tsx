import type { ComponentChildren } from 'preact';
import type { Insight } from './lib/insights.ts';
import { CardChart } from './charts.tsx';
import { Signed } from './signed.tsx';

export function Panel({ title, note, side, table, children, flush }: { title: string; note?: ComponentChildren; side?: ComponentChildren; table?: { head: string[]; rows: (string | number)[][] }; children: ComponentChildren; flush?: boolean }) {
    return (
        <section class="panel">
            <div class={`panel__head${side ? ' panel__head--side' : ''}`}><h2>{title}</h2>{side}{note && <p class="muted small"><Signed>{note}</Signed></p>}</div>
            <div class={flush ? undefined : 'panel__body'}>{children}</div>
            {table && <details class="numbers"><summary>Show the numbers</summary><div class="scroll"><table>
                <thead><tr>{table.head.map(h => <th>{h}</th>)}</tr></thead>
                <tbody>{table.rows.map(r => <tr>{r.map(c => <td><Signed>{c}</Signed></td>)}</tr>)}</tbody>
            </table></div></details>}
        </section>
    );
}
export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
    return <div class="segmented" role="group" aria-label={label}>{options.map(([k, l]) => <button type="button" aria-pressed={k === value} data-label={l} onClick={() => onChange(k)}>{l}</button>)}</div>;
}
export const Legend = ({ items }: { items: { name: string; color: string }[] }) => <div class="legend">{items.map(i => <span><i style={{ background: i.color }} />{i.name}</span>)}</div>;
export const Delta = ({ v, children }: { v: number; children: ComponentChildren }) => <span class={v > 0 ? 'up' : v < 0 ? 'down' : undefined}>{children}</span>;
export const Stat = ({ label, value, sub, v }: { label: string; value: string; sub?: string; v?: number }) => (
    <div class="stat"><span class="muted small">{label}</span><strong class={v ? (v > 0 ? 'up' : 'down') : undefined}><Signed>{value}</Signed></strong>{sub && <span class="muted small"><Signed>{sub}</Signed></span>}</div>
);
export const Insights = ({ list }: { list: Insight[] }) => (
    <div class="insights">{list.map(i => <a class="panel insight" href={i.href}><strong><Signed>{i.title}</Signed></strong><p><Signed>{i.text}</Signed></p><CardChart {...i.chart} /></a>)}</div>
);
/** Ranked bars with the value at the end. Signed ones start from a line in the middle: losses to the left, gains to the right.
 * With `head`, the headers of the value and percentage columns, each row also shows its `pct`. */
export function Bars({ rows, signed, head, max: top, color = 'var(--plain)' }: { signed?: boolean; head?: [ComponentChildren, ComponentChildren]; color?: string; max?: number; rows: { label: string; v: number; text: string; pct?: string; sub?: string; href?: string; total?: boolean }[] }) {
    const max = top ?? Math.max(...rows.map(r => Math.abs(r.v)), 1e-9);
    return <div class={`bars${signed ? ' bars--signed' : ''}${head ? ' bars--pct' : ''}`}>
        {head && <div class="bars__row bars__head"><span /><span />{head.map(h => <span class="bars__value">{h}</span>)}</div>}
        {rows.map(r => <div class={`bars__row${r.total ? ' bars__row--total' : ''}`}>
        <span class="bars__label">{r.href ? <a href={r.href}>{r.label}</a> : r.label}</span>
        <span class="bars__track">{Math.abs(r.v) >= .5 && <i class={signed && r.v < 0 ? 'left' : undefined} style={{ width: `${Math.abs(r.v) / max * (signed ? 50 : 100)}%`, background: signed ? (r.v < 0 ? 'var(--down)' : 'var(--up)') : color }} />}</span>
        <span class="bars__value"><Signed>{r.text}</Signed>{r.sub && <small class="muted">{r.sub}</small>}</span>
        {head && <span class="bars__value"><Signed>{r.pct}</Signed></span>}
    </div>)}
    </div>;
}
