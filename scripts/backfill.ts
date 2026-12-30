// Fills encrypted/days/ from the git history, from before the syncs wrote those files themselves. Safe to run again: it only adds what is missing.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import type { DayFile, Holding } from '../src/lib/source.ts';

const require = createRequire(import.meta.url);
const { decrypt } = require('./crypto-utils.js') as { decrypt(p: unknown, password: string): unknown };
const { addSync, dayOf, readDay, writeDay } = require('./day-files.js') as {
    addSync(day: DayFile | null, sync: { t: string; holdings: Holding[]; fx: number; xeqt: unknown }): DayFile;
    dayOf(t: string): string; readDay(d: string, password: string): DayFile | null; writeDay(day: DayFile, password: string): void;
};
const password = process.env.PORTFOLIO_PASSWORD;
if (!password) { console.error('Set PORTFOLIO_PASSWORD.'); process.exit(1); }
const git = (...args: string[]) => execFileSync('git', ['-C', resolve(import.meta.dirname, '..'), ...args], { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] });
const at = (hash: string, f: string) => { try { return JSON.parse(git('show', `${hash}:${f}`)); } catch { return undefined; } };
const rate = (hash: string): number | undefined => at(hash, 'data/fx.json')?.usdCadRate || undefined;

if (git('rev-parse', '--is-shallow-repository').trim() === 'true') { console.error('This clone does not have the whole history. Run: git fetch --unshallow'); process.exit(1); }
const days = new Map<string, DayFile | null>(), changed = new Set<string>();
const commits = git('log', '--reverse', '--format=%H %cI', '--', 'encrypted/holdings.enc').trim().split('\n').map(l => l.split(' '));
let fx: number | undefined, added = 0, bad = 0;
for (const [hash, date] of commits) {
    const t = new Date(date).toISOString(), d = dayOf(t);
    if (!days.has(d)) days.set(d, readDay(d, password));
    const day = days.get(d)!;
    if (day?.syncs.some(s => s.t === t)) { fx = day.fx; continue; }
    // From here on the syncs wrote the day themselves.
    if (git('ls-tree', '--name-only', hash, 'encrypted/days').trim()) continue;
    // The oldest versions have no exchange rate: they use the first one there is.
    fx = rate(hash) ?? fx;
    for (let i = 0; !fx && i < commits.length; i++) fx = rate(commits[i][0]);
    if (!fx) { console.error('No exchange rate in the history.'); process.exit(1); }
    try {
        const holdings = decrypt(at(hash, 'encrypted/holdings.enc'), password) as Holding[];
        days.set(d, addSync(day, { t, holdings, fx, xeqt: at(hash, 'data/benchmarks.json')?.benchmarks?.XEQT }));
        changed.add(d); added++;
    } catch (e) { bad++; console.warn(`${t}: could not read (${(e as Error).message})`); }
}
for (const d of changed) writeDay(days.get(d)!, password);
console.log(`${added} syncs added to ${changed.size} days, ${bad} could not be read.`);
