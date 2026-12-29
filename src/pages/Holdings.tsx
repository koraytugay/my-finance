import type { Data } from '../types.ts';
import { activity, isCash, positions, REGIONS, type Position } from '../lib/calc.ts';
import { count, date, day, money, name, pct, plural } from '../lib/format.ts';
import { setQuery, type Route } from '../lib/router.ts';
import { LineChart, Spark } from '../charts.tsx';
import { Delta, Panel, Stat } from '../ui.tsx';
import { ActivityList, holdingHref } from './Today.tsx';

/** "US stocks", or the two largest parts of a mixed fund. */
function what(data: Data, t: string) {
    if (isCash(t)) return 'Bank and brokerage cash';
    const parts = REGIONS.map(([k, l]) => [l, data.tickers[t].mix[k] ?? 0] as const).filter(p => p[1] >= .05).sort((a, b) => b[1] - a[1]);
    return `${parts.slice(0, 2).map(p => p[0]).join(', ')}${parts.length > 2 ? ' and more' : ''} · ${data.tickers[t].strategy}`;
}

export function Holdings({ data, route }: { data: Data; route: Route }) {
    const cols: [keyof Position, string][] = [['t', 'Holding'], ['value', 'Value'], ['weight', 'Weight'], ['price', 'Price'], ['since', `Price since ${day(data.days[0].d)}`]];
    const key = (route.query.get('s') ?? 'value') as keyof Position, asc = route.query.get('d') === 'asc';
    const list = positions(data).sort((a, b) => {
        const c = key === 't' ? name(b.t).localeCompare(name(a.t)) : ((b[key] as number) ?? -1e9) - ((a[key] as number) ?? -1e9);
        return asc ? -c : c;
    });
    return (
        <main class="page">
            <Panel title={plural(list.length, 'holding')} note="Each one added up across your accounts. Click a name for its chart." flush>
                <div class="scroll"><table class="holdings">
                    <thead><tr>{cols.map(([k, l]) => <th aria-sort={k === key ? (asc ? 'ascending' : 'descending') : undefined}><button type="button" onClick={() => setQuery(route, { s: k, d: k === key ? (asc ? null : 'asc') : k === 't' ? 'asc' : null })}>{l}{k === key ? (asc ? ' ↑' : ' ↓') : ''}</button></th>)}<th>Price trend</th></tr></thead>
                    <tbody>{list.map(p => <tr>
                        <td><a class="link" href={holdingHref(p.t)}>{name(p.t)}</a><small class="muted">{what(data, p.t)}</small></td>
                        <td>{money(p.value)}</td>
                        <td><span class="weight"><i style={{ width: `${p.weight / Math.max(...list.map(l => l.weight)) * 100}%` }} /></span>{pct(p.weight, 1, false)}</td>
                        <td>{isCash(p.t) ? '' : money(p.price, 'CAD', { cents: true })}</td>
                        <td>{p.since === null ? '' : <Delta v={p.since}>{pct(p.since)}</Delta>}</td>
                        <td>{!isCash(p.t) && <Spark values={data.tickers[p.t].price.filter(v => v !== null) as number[]} />}</td>
                    </tr>)}</tbody>
                </table></div>
            </Panel>
        </main>
    );
}

export function Holding({ data, t }: { data: Data; t: string }) {
    const k = data.tickers[t], p = positions(data).find(x => x.t === t);
    if (!k) return <main class="page"><p class="empty">You don't have {name(t)}. <a class="link" href="#/holdings">All holdings</a></p></main>;
    const idx = data.days.map((_, i) => i).filter(i => k.price[i] !== null), dates = idx.map(i => data.days[i].d);
    const price = idx.map(i => k.price[i]!), value = idx.map(i => k.price[i]! * k.shares[i]!), weight = idx.map((i, j) => value[j] / data.days[i].cad * 100), cash = isCash(t);
    const acts = activity(data.changes.filter(c => c.t === t)), lots = data.lots.filter(l => l.t === t).sort((a, b) => b.value - a.value);
    const cents = (v: number) => money(v, 'CAD', { cents: true });
    return (
        <main class="page">
            <div><a class="link small" href="#/holdings">← Holdings</a><h1>{name(t)}</h1><p class="muted">{what(data, t)}</p></div>
            {p ? <div class="stats panel panel__body">
                <Stat label="Value" value={money(p.value)} /><Stat label="Weight" value={pct(p.weight, 1, false)} />
                {!cash && <><Stat label="Price" value={cents(p.price)} /><Stat label="Shares" value={count(lots.reduce((s, l) => s + l.n, 0))} />
                    {k.dayPct !== null && <Stat label="Last trading day" value={pct(k.dayPct, 2)} v={k.dayPct} />}
                    {p.since !== null && <Stat label={`Price since ${day(dates[0])}`} value={pct(p.since)} v={p.since} />}</>}
            </div> : <p class="muted">You no longer hold it. These are the days you did.</p>}
            {!cash && <Panel title="Price" note="In Canadian dollars" table={{ head: ['Day', 'Price'], rows: dates.map((d, i) => [date(d), cents(price[i])]).reverse() }}>
                <LineChart label={`${name(t)} price`} height={300} dates={dates} yFmt={cents} series={[{ name: 'Price', color: 'var(--c1)', values: price }]}
                    tip={i => ({ title: date(dates[i]), rows: [{ label: 'Price', value: cents(price[i]) }, { label: 'Shares', value: count(k.shares[idx[i]]!) }, { label: 'Value', value: money(value[i]) }] })} />
            </Panel>}
            <Panel title="Weight in your net worth" table={{ head: ['Day', 'Weight', 'Value'], rows: dates.map((d, i) => [date(d), pct(weight[i], 1, false), money(value[i])]).reverse() }}>
                <LineChart label={`${name(t)} weight`} height={200} zero dates={dates} yFmt={v => pct(v, 1, false)} series={[{ name: 'Weight', color: 'var(--c1)', values: weight, area: true }]}
                    tip={i => ({ title: date(dates[i]), rows: [{ label: 'Weight', value: pct(weight[i], 1, false) }, { label: 'Value', value: money(value[i]) }] })} />
            </Panel>
            <div class="columns">
                {lots.length > 0 && <Panel title="Where it is" flush><div class="scroll"><table><thead><tr><th>Account</th>{!cash && <th>Shares</th>}<th>Value</th></tr></thead>
                    <tbody>{lots.map(l => <tr><td>{l.broker} {l.account.toUpperCase() === 'CASH' ? '' : l.account}</td>{!cash && <td>{count(l.n)}</td>}<td>{money(l.value)}</td></tr>)}</tbody></table></div></Panel>}
                <Panel title="Changes" note={`Since ${date(data.days[0].d)}`} flush><ActivityList list={acts} /></Panel>
            </div>
        </main>
    );
}
