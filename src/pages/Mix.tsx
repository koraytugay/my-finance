import type { Data } from '../types.ts';
import { registration, split } from '../lib/calc.ts';
import { date, money, pct } from '../lib/format.ts';
import { ShareChart } from '../charts.tsx';
import { Bars, Legend, Panel } from '../ui.tsx';

const CLASSES = [['stocks', 'Stocks', 'var(--c1)'], ['fixed', 'Fixed income & cash', 'var(--c2)'], ['metals', 'Precious metals', 'var(--c3)'], ['crypto', 'Crypto', 'var(--c4)']] as const;
const REG = ['var(--reg)', 'var(--nonreg)'];

export function Mix({ data }: { data: Data }) {
    const ws = data.weeks, share = (w: typeof ws[number], k: typeof CLASSES[number][0]) => w[k] / (w.stocks + w.fixed + w.metals + w.crypto) * 100;
    const bars = (by: Parameters<typeof split>[1]) => <Bars rows={split(data, by).map(s => ({ label: s.k, v: s.v, text: pct(s.p, 1, false), sub: money(s.v) }))} />;
    const reg = registration(data), now = ws.at(-1)!;
    return (
        <main class="page">
            <Panel title="How your mix changed" note={`Share of net worth since ${date(ws[0].d)}`} side={<Legend items={CLASSES.map(([, name, color]) => ({ name, color }))} />}
                table={{ head: ['Week', ...CLASSES.map(c => c[1])], rows: ws.map(w => [date(w.d), ...CLASSES.map(c => `${pct(share(w, c[0]), 1, false)} (${money(w[c[0]])})`)]).reverse() }}>
                <ShareChart label="Share of each asset class by week" dates={ws.map(w => w.d)} series={CLASSES.map(([k, name, color]) => ({ name, color, values: ws.map(w => share(w, k)) }))}
                    tip={i => ({ title: date(ws[i].d), rows: CLASSES.map(([k, label, color]) => ({ color, label, value: `${pct(share(ws[i], k), 1, false)} · ${money(ws[i][k])}` })) })} />
            </Panel>
            <Panel title="Registered and Non-Registered" note="Bank cash counts as Non-Registered">
                <div class="two">{reg.map((g, i) => <div style={{ width: `${g.p}%`, background: REG[i], color: i ? 'var(--ink)' : '#fff' }}><span>{g.k}</span><strong>{pct(g.p, 0, false)}</strong><span>{money(g.v)}</span></div>)}</div>
                <div class="groups">{reg.map((g, i) => <div><h3>{g.k}</h3><Bars color={REG[i]} max={Math.max(...reg.flatMap(r => r.parts.map(p => p.v)))} rows={g.parts.map(s => ({ label: s.k, v: s.v, text: pct(s.p, 1, false), sub: money(s.v) }))} /></div>)}</div>
            </Panel>
            <div class="columns">
                <div class="stack">
                    <Panel title="Category" flush><table class="category">
                        <thead><tr><th>Category</th><th>Total value</th><th>Percentage</th></tr></thead>
                        <tbody>{CLASSES.map(([k, name, color]) => <tr><td><Legend items={[{ name, color }]} /></td><td>{money(now[k])}</td><td>{pct(share(now, k), 2, false)}</td></tr>)}</tbody>
                        <tfoot><tr><td>Total</td><td>{money(now.cad)}</td><td>100%</td></tr></tfoot>
                    </table><div class="catbar" aria-hidden="true">{CLASSES.map(([k, , color]) => <i style={{ flexGrow: share(now, k), background: color }} />)}</div></Panel>
                    <Panel title="Region" note="Looking inside each ETF">{bars('region')}</Panel>
                </div>
                <div class="stack">
                    <Panel title="Strategy">{bars('strategy')}</Panel>
                    <Panel title="Brokerage or bank">{bars('broker')}</Panel>
                </div>
            </div>
        </main>
    );
}
