// Turns the files in encrypted/ and data/ into public/data.enc, encrypted with the same password.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Settings } from '../src/types.ts';
import { decrypt, type Locked } from '../src/lib/crypto.ts';
import { addDay, addSyncs, dayOf, empty, setWeeks, type DayFile, type Holding, type Row, type Snapshot } from '../src/lib/source.ts';
import { lock } from './lock.ts';

const password = process.env.PORTFOLIO_PASSWORD;
if (!password) { console.error('Set PORTFOLIO_PASSWORD.'); process.exit(1); }
const path = (f: string) => resolve(import.meta.dirname, '..', f), json = (f: string) => JSON.parse(readFileSync(path(f), 'utf8'));
const open = <T,>(f: string) => decrypt<T>(json(f) as Locked, password);

// Any file that does not open stops the build: better the old site than one with days missing.
const names = readdirSync(path('encrypted/days')).filter(f => /^\d{4}-\d\d-\d\d\.enc$/.test(f)).sort();
const days = await Promise.all(names.map(f => open<DayFile>(`encrypted/days/${f}`)));
const data = empty();
for (const day of days) addDay(data, day);

const synced: string = json('data/sync.json').lastSynced;
const now: Snapshot = { d: dayOf(synced), holdings: await open<Holding[]>('encrypted/holdings.enc'), fx: json('data/fx.json').usdCadRate };
setWeeks(data, { rows: await open<Row[]>('encrypted/history.enc'), benchmarks: json('data/benchmarks.json'), synced }, now);
addSyncs(data, days.flatMap(d => d.syncs));
data.promotion = existsSync(path('encrypted/settings.enc')) ? (await open<Settings>('encrypted/settings.enc')).promotion : null;

const out = process.env.OUT ?? 'public/data.enc';
writeFileSync(path(out), lock(data, password));
console.log(`${out}: ${data.weeks.length} weeks, ${data.days.length} days, ${data.syncs!.length} syncs this week, ${Object.keys(data.tickers).length} tickers, ${data.changes.length} changes, synced ${synced}`);
