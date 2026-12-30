// Opens data.enc, then adds what my-finance has synced since, straight from GitHub. The password never leaves the browser.
import type { Data, Sync } from '../types.ts';
import { decrypt, type Locked } from './crypto.ts';
import { sum } from './calc.ts';
import { addDay, addSyncs, dayOf, inWeek, setWeeks, xeqtOf, type Benchmarks, type Holding, type Row, type Snapshot } from './source.ts';

const REPO = 'koraytugay/my-finance';

async function get<T>(url: string): Promise<T> {
    const r = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
    return r.json();
}
const file = <T,>(sha: string, path: string) => get<T>(`https://raw.githubusercontent.com/${REPO}/${sha}/${path}`);

export async function unlock(password: string): Promise<Data> {
    const r = await fetch('data.enc', { cache: 'no-cache' });
    if (!r.ok) throw new Error('No data yet. Run: npm run data');
    return decrypt<Data>(await r.json(), password);
}

const CACHE = 'my-finance-syncs';
/** The value and XEQT's price at each commit. The files are kept in the browser as they are, so still encrypted, so that a reload doesn't download them again. */
async function values(commits: { sha: string; t: string }[], password: string): Promise<Sync[]> {
    const cache = await globalThis.caches?.open(CACHE).catch(() => undefined), out: Sync[] = [], left = [...commits];
    const load = async <T,>(c: { sha: string; t: string }, path: string): Promise<T> => {
        const url = `https://raw.githubusercontent.com/${REPO}/${c.sha}/${path}`, kept = await cache?.match(url);
        if (kept) return kept.json();
        const json = await get<T>(url);
        await cache?.put(url, new Response(JSON.stringify(json), { headers: { 'x-synced': c.t } })).catch(() => {});
        return json;
    };
    const next = async () => {
        for (let c; (c = left.pop());) {
            try {
                const [locked, benchmarks] = await Promise.all([load<Locked>(c, 'encrypted/holdings.enc'), load<Benchmarks>(c, 'data/benchmarks.json')]);
                out.push({ t: c.t, cad: sum((await decrypt<Holding[]>(locked, password)).map(h => h.sum)), xeqt: xeqtOf(benchmarks) });
            } catch (e) { console.warn(`Could not read the sync of ${c.t}:`, (e as Error).message); }
        }
    };
    await Promise.all(Array.from({ length: 6 }, next));
    return out;
}
/** Forgets the files of the weeks before. */
async function tidy(before: string) {
    const cache = await caches.open(CACHE);
    for (const r of await cache.keys()) {
        const date = (await cache.match(r))?.headers.get('x-synced');
        if (date && !inWeek(date, before)) await cache.delete(r);
    }
}

/** The data with every sync since `data.synced`, or `data` itself when there is none.
 * `early` gets it first without the syncs between the last ones of each day, which take longer. */
export async function update(data: Data, password: string, early: (d: Data) => void): Promise<Data> {
    // Newest first. About 32 syncs a day, so ten pages is a month; the site is rebuilt every day.
    const commits: { sha: string; commit: { committer: { date: string } } }[] = [];
    for (let page = 1; page <= 10; page++) {
        const list = await get<typeof commits>(`https://api.github.com/repos/${REPO}/commits?path=encrypted/holdings.enc&since=${data.synced}&per_page=100&page=${page}`);
        commits.push(...list);
        if (list.length < 100) break;
    }
    if (!commits.length) return data;
    const newest = commits[0].sha, meta = await file<{ lastSynced: string }>(newest, 'data/sync.json');
    if (meta.lastSynced <= data.synced) return data;

    const lastOfDay = new Map<string, string>();
    for (const c of commits) { const d = dayOf(c.commit.committer.date); if (!lastOfDay.has(d)) lastOfDay.set(d, c.sha); }
    const [days, rows, benchmarks] = await Promise.all([
        Promise.all([...lastOfDay].reverse().map(async ([d, sha]): Promise<Snapshot> => {
            const [locked, fx] = await Promise.all([file<Locked>(sha, 'encrypted/holdings.enc'), file<{ usdCadRate: number }>(sha, 'data/fx.json')]);
            return { d, holdings: await decrypt<Holding[]>(locked, password), fx: fx.usdCadRate };
        })),
        file<Locked>(newest, 'encrypted/history.enc').then(l => decrypt<Row[]>(l, password)),
        file<Benchmarks>(newest, 'data/benchmarks.json'),
    ]);
    const next = structuredClone(data);
    for (const s of days) addDay(next, s);
    setWeeks(next, { rows, benchmarks, synced: meta.lastSynced }, days.at(-1)!);
    addSyncs(next, []);
    early(next);
    const before = next.weeks.at(-2)?.d ?? '', full = structuredClone(next);
    addSyncs(full, await values(commits.map(c => ({ sha: c.sha, t: c.commit.committer.date })).filter(c => inWeek(c.t, before)), password));
    tidy(before).catch(() => {});
    return full;
}
