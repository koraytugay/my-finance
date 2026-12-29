// Shows encrypted/settings.enc, or replaces it with the JSON given on standard input. For amounts that must not be readable in the code.
//   npm run settings                                                                    shows it
//   echo '{"promotion":{"name":"…","monthly":100,"last":"2030-03"}}' | npm run settings -- --set
// `last` is the last month it is paid; use "promotion": null for none.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Settings } from '../src/types.ts';
import { decrypt } from '../src/lib/crypto.ts';
import { lock } from './lock.ts';

const password = process.env.PORTFOLIO_PASSWORD, file = resolve(import.meta.dirname, '../encrypted/settings.enc');
if (!password) { console.error('Set PORTFOLIO_PASSWORD.'); process.exit(1); }
if (process.argv.includes('--set')) {
    const s: Settings = JSON.parse(readFileSync(0, 'utf8')), p = s.promotion;
    if (p !== null && !(p?.name && p.monthly > 0 && /^\d{4}-(0[1-9]|1[0-2])$/.test(p.last))) { console.error('Needs "promotion" with name, monthly and last (YYYY-MM), or null.'); process.exit(1); }
    writeFileSync(file, lock({ promotion: p }, password));
    console.log('Saved. Commit encrypted/settings.enc and push it.');
} else console.log(existsSync(file) ? JSON.stringify(await decrypt<Settings>(JSON.parse(readFileSync(file, 'utf8')), password), null, 2) : 'No settings yet.');
