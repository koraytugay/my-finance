// Turns the encrypted files and their git history into public/data.enc, encrypted with the same password.
// The daily values exist only in the git history of encrypted/holdings.enc, so that history must not be squashed or removed
// unless `npm run save-days` has first saved them in encrypted/days.enc, which is then used as the start.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Data, Settings, Sync } from '../src/types.ts';
import { decrypt, type Locked } from '../src/lib/crypto.ts';
import { addDay, addSyncs, dayOf, empty, inWeek, setWeeks, xeqtOf, type Holding, type Row, type Snapshot } from '../src/lib/source.ts';
import { sum } from '../src/lib/calc.ts';
import { lock } from './lock.ts';

const password = process.env.PORTFOLIO_PASSWORD, save = process.argv.includes('--save');
if (!password) { console.error('Set PORTFOLIO_PASSWORD.'); process.exit(1); }
const root = resolve(import.meta.dirname, '..'), path = (f: string) => resolve(root, f);
const git = (...args: string[]) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] });
const at = (hash: string, f: string) => JSON.parse(git('show', `${hash}:${f}`)), json = (f: string) => JSON.parse(readFileSync(path(f), 'utf8'));
const open = <T,>(f: string) => decrypt<T>(json(f) as Locked, password);

const data = existsSync(path('encrypted/days.enc')) ? await open<Data>('encrypted/days.enc') : empty();
const rows = await open<Row[]>('encrypted/history.enc'), before = rows.at(-2)?.date ?? '';
const lastOfDay = new Map<string, string>(), thisWeek: [t: string, hash: string][] = [];
for (const line of git('log', '--reverse', '--format=%H %cI', '--', 'encrypted/holdings.enc').trim().split('\n')) {
    const [hash, date] = line.split(' ');
    if (Date.parse(date) > Date.parse(data.synced || '2000-01-01')) {
        lastOfDay.set(dayOf(date), hash);
        if (inWeek(date, before)) thisWeek.push([date, hash]);
    }
}
const rate = (hash: string): number | undefined => { try { return at(hash, 'data/fx.json').usdCadRate || undefined; } catch { return undefined; } };
// The oldest versions have no exchange rate: they use the first one there is.
let fx = 0;
for (const hash of lastOfDay.values()) if ((fx = rate(hash) ?? 0)) break;
fx ||= json('data/fx.json').usdCadRate;
let bad = 0;
for (const [d, hash] of lastOfDay) {
    fx = rate(hash) ?? fx;
    try { addDay(data, { d, holdings: await decrypt<Holding[]>(at(hash, 'encrypted/holdings.enc'), password), fx }); }
    catch { bad++; console.warn(`${d}: could not read`); }
}
// Better the old site than one without its history, for example after a password change.
if (bad > 3) { console.error(`${bad} days could not be read. See "Changing the password" in HOWTO.md.`); process.exit(1); }

const synced: string = json('data/sync.json').lastSynced;
const now: Snapshot = { d: dayOf(synced), holdings: await open<Holding[]>('encrypted/holdings.enc'), fx: json('data/fx.json').usdCadRate };
setWeeks(data, { rows, benchmarks: json('data/benchmarks.json'), synced }, now);
const syncs: Sync[] = [];
for (const [t, hash] of thisWeek) {
    try { syncs.push({ t, cad: sum((await decrypt<Holding[]>(at(hash, 'encrypted/holdings.enc'), password)).map(h => h.sum)), xeqt: xeqtOf(at(hash, 'data/benchmarks.json')) }); }
    catch { console.warn(`${t}: could not read`); }
}
addSyncs(data, syncs);
data.promotion = existsSync(path('encrypted/settings.enc')) ? (await open<Settings>('encrypted/settings.enc')).promotion : null;

const out = save ? 'encrypted/days.enc' : process.env.OUT ?? 'public/data.enc';
writeFileSync(path(out), lock(data, (save && process.env.NEW_PASSWORD) || password));
console.log(`${out}: ${data.weeks.length} weeks, ${data.days.length} days, ${data.syncs!.length} syncs this week, ${Object.keys(data.tickers).length} tickers, ${data.changes.length} changes, synced ${synced}`);
