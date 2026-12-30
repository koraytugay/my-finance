import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { lock } from '../scripts/lock.ts';
import { decrypt, type Locked } from '../src/lib/crypto.ts';

// What sync.js uses to write encrypted/*.enc and to open the Google key.
const sync = createRequire(import.meta.url)('../scripts/crypto-utils.js') as { encrypt(d: unknown, p: string, o?: { gzip: boolean }): Locked & Record<string, unknown>; decrypt(e: unknown, p: string): unknown };
const sample = { message: 'héllo', amount: 12345.67 };

test('the sync opens its own files, but not with a wrong password or a changed tag', () => {
    const e = sync.encrypt(sample, 'a');
    assert.deepEqual(sync.decrypt(e, 'a'), sample);
    assert.throws(() => sync.decrypt(e, 'b'));
    assert.throws(() => sync.decrypt({ ...e, tag: Buffer.alloc(16).toString('base64') }, 'a'));
    assert.deepEqual([e.version, e.algorithm, e.kdf], [1, 'AES-256-GCM', 'PBKDF2']);
});
test("the browser opens the sync's files and the site's own, but not with a wrong password", async () => {
    for (const e of [sync.encrypt(sample, 'a'), sync.encrypt(sample, 'a', { gzip: true }), JSON.parse(lock(sample, 'a')) as Locked]) {
        assert.deepEqual(await decrypt(e, 'a'), sample);
        await assert.rejects(decrypt(e, 'b'), /password/);
    }
});
test('the sync opens its compressed files', () => assert.deepEqual(sync.decrypt(sync.encrypt(sample, 'a', { gzip: true }), 'a'), sample));
