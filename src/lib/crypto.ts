export interface Locked { iterations: number; salt: string; iv: string; tag?: string; data: string; /** Compressed before it was encrypted. */ gzip?: boolean }
const bytes = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/** Opens a file made by my-finance (separate `tag`) or by scripts/build-data.ts (tag at the end of `data`). */
export async function decrypt<T>(p: Locked, password: string): Promise<T> {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt: bytes(p.salt), iterations: p.iterations, hash: 'SHA-256' },
        base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const data = bytes(p.data), tag = p.tag ? bytes(p.tag) : new Uint8Array(), all = new Uint8Array(data.length + tag.length);
    all.set(data); all.set(tag, data.length);
    let plain: ArrayBuffer;
    try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(p.iv) }, key, all); }
    catch { throw new Error('That password does not open the data.'); }
    return new Response(p.gzip ? new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip')) : plain).json();
}
