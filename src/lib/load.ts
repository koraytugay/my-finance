// Opens data.enc, then adds what my-finance has synced since, straight from GitHub. The password never leaves the browser.
import type { Data } from '../types.ts';
import { decrypt, type Locked } from './crypto.ts';
import { addDay, addSyncs, dayOf, daysBetween, setWeeks, type Benchmarks, type DayFile, type Row } from './source.ts';

const REPO = 'koraytugay/my-finance';

/** The JSON at `url`, or null when there is no such file. */
async function find<T>(url: string): Promise<T | null> {
    const r = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
    return r.json();
}
async function get<T>(url: string): Promise<T> {
    const json = await find<T>(url);
    if (!json) throw new Error(`${url}: HTTP 404`);
    return json;
}

export async function unlock(password: string): Promise<Data> {
    const r = await fetch('data.enc', { cache: 'no-cache' });
    if (!r.ok) throw new Error('No data yet. Run: npm run data');
    return decrypt<Data>(await r.json(), password);
}

/** The data with every sync since `data.synced`, or `data` itself when there is none. */
export async function update(data: Data, password: string): Promise<Data> {
    // Files are read at the newest commit, not at `main`, which GitHub keeps cached for minutes.
    const [newest] = await get<{ sha: string }[]>(`https://api.github.com/repos/${REPO}/commits?path=data/sync.json&per_page=1`);
    const url = (path: string) => `https://raw.githubusercontent.com/${REPO}/${newest.sha}/${path}`;
    const { lastSynced } = await get<{ lastSynced: string }>(url('data/sync.json'));
    if (lastSynced <= data.synced) return data;

    // The day of the last sync again, as it has grown since. There is no file for a day without syncs.
    const [files, rows, benchmarks] = await Promise.all([
        Promise.all(daysBetween(dayOf(data.synced), dayOf(lastSynced)).map(async d => {
            const locked = await find<Locked>(url(`encrypted/days/${d}.enc`));
            return locked && decrypt<DayFile>(locked, password);
        })),
        get<Locked>(url('encrypted/history.enc')).then(l => decrypt<Row[]>(l, password)),
        get<Benchmarks>(url('data/benchmarks.json')),
    ]);
    const days = files.filter(f => f !== null);
    if (!days.length) return data;
    const next = structuredClone(data);
    for (const d of days) addDay(next, d);
    setWeeks(next, { rows, benchmarks, synced: lastSynced }, days.at(-1)!);
    addSyncs(next, days.flatMap(d => d.syncs));
    return next;
}
