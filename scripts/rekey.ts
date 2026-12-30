// Encrypts every file in encrypted/ again with NEW_PASSWORD. Nothing is written unless all of them open with PORTFOLIO_PASSWORD.
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { decrypt, type Locked } from '../src/lib/crypto.ts';

const { encrypt } = createRequire(import.meta.url)('./crypto-utils.js') as { encrypt(d: unknown, p: string, o: { gzip: boolean }): Locked };
const password = process.env.PORTFOLIO_PASSWORD, next = process.env.NEW_PASSWORD;
if (!password || !next) { console.error('Set PORTFOLIO_PASSWORD and NEW_PASSWORD.'); process.exit(1); }
const dir = resolve(import.meta.dirname, '../encrypted'), files = (readdirSync(dir, { recursive: true }) as string[]).filter(f => f.endsWith('.enc'));
const done: [file: string, text: string][] = [];
for (const f of files) {
    const locked = JSON.parse(readFileSync(resolve(dir, f), 'utf8')) as Locked;
    try { done.push([f, JSON.stringify(encrypt(await decrypt(locked, password), next, { gzip: !!locked.gzip }), null, 2)]); }
    catch (e) { console.error(`${f}: ${(e as Error).message} Nothing was changed.`); process.exit(1); }
}
for (const [f, text] of done) writeFileSync(resolve(dir, f), text);
console.log(`${done.length} files encrypted with the new password.`);
