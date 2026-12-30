import { useState } from 'preact/hooks';
import type { Data } from '../types.ts';
import { dividends } from '../lib/calc.ts';
import { money, MONTHS, name, pct } from '../lib/format.ts';
import { CASH_YIELD, TAX } from '../yields.ts';
import { BarChart } from '../charts.tsx';
import { Signed } from '../signed.tsx';
import { Choice, Panel, Stat } from '../ui.tsx';
import { holdingHref } from './Today.tsx';

export function Dividends({ data }: { data: Data }) {
    const [mode, setMode] = useState<'after' | 'before'>(() => (localStorage.getItem('dividends-tax') === 'before' ? 'before' : 'after')), net = mode === 'after';
    const d = dividends(data, net), promo = d.rows.some(r => r.promotion) ? data.promotion : null, about = (v: number) => money(Math.round(v / 10) * 10);
    return (
        <main class="page">
            <div class="controls"><Choice label="Tax" value={mode} onChange={m => { localStorage.setItem('dividends-tax', m); setMode(m); }} options={[['after', 'After tax'], ['before', 'Before tax']]} /></div>
            <section class="hero">
                <div><p class="muted">Expected income a year, {net ? 'after' : 'before'} tax</p><h1 class="hero__value">{about(d.total)}</h1><p class="hero__usd">{pct(d.yield, 1, false)} yield on your ETFs and cash</p></div>
                <div class="stats stats--fixed">
                    <Stat label="Average a month" value={about(d.total / 12)} />
                    <Stat label="Tax" value={about(d.tax)} sub={`${pct(d.tax / d.gross * 100, 0, false)} of ${about(d.gross)}`} />
                    <Stat label="Registered" value={about(d.registered)} sub={pct(d.registered / d.total * 100, 0, false)} />
                    <Stat label="Non-Registered" value={about(d.total - d.registered)} sub={pct((1 - d.registered / d.total) * 100, 0, false)} />
                </div>
            </section>
            <Panel title="Through the year" note="Roughly, by the months each ETF usually pays in. Cash interest is spread evenly."
                table={{ head: ['Month', 'Expected'], rows: d.months.map((m, i) => [MONTHS[i], money(m)]) }}>
                <BarChart label="Expected income by month" height={300} color="var(--c1)" dates={MONTHS} values={d.months} yFmt={v => money(v)} xTicks={MONTHS.map((m, i) => ({ i, label: innerWidth < 600 ? m[0] : m }))}
                    tip={i => ({ title: MONTHS[i], rows: [{ label: `Expected, ${net ? 'after' : 'before'} tax`, value: money(d.months[i]) }] })} />
            </Panel>
            <Panel title="By holding" flush note="A year, using a rough fixed yield for each ETF, rounded down a little.">
                <div class="scroll income"><table>
                    <thead><tr><th>Holding</th><th>Before tax</th><th>Tax</th><th>After tax</th><th>Yield before tax</th><th>Value</th></tr></thead>
                    <tbody>{d.rows.map(r => {
                        const unknown = !r.promotion && r.yield === null;
                        return <tr><td>{r.promotion ? <span class="promo">{r.t}</span> : <a class="link" href={holdingHref(r.t)}>{name(r.t)}</a>}</td>
                            <td class={net ? 'muted' : 'chosen'}>{unknown ? '?' : money(r.gross)}</td>
                            <td class="muted"><Signed>{r.tax >= .5 ? money(-r.tax) : '–'}</Signed></td><td class={net ? 'chosen' : 'muted'}>{unknown ? '?' : money(r.gross - r.tax)}</td>
                            <td>{r.promotion ? '–' : unknown ? '?' : pct(r.yield!, 1, false)}</td><td>{r.promotion ? '–' : money(r.value)}</td></tr>;
                    })}</tbody>
                </table></div>
            </Panel>
            <p class="muted small">{promo && `The promotion is ${money(promo.monthly)} a month before tax, until ${MONTHS[+promo.last.slice(5) - 1]} ${promo.last.slice(0, 4)}. `}Tax is a rough guess: none in registered accounts; in Non-Registered, {TAX.canadian}% on Canadian dividends and {TAX.foreign}% on foreign dividends, bond ETFs, cash interest{promo && ' and the promotion'}. Cash is assumed to earn {CASH_YIELD}% a year. RRSP withdrawals are taxed later, which isn't counted.</p>
        </main>
    );
}
