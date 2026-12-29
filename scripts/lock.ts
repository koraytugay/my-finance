import { createCipheriv, pbkdf2Sync, randomBytes } from 'node:crypto';

/** Encrypts data for `decrypt` in src/lib/crypto.ts. */
export function lock(data: unknown, password: string) {
    const iterations = 600_000, salt = randomBytes(16), iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', pbkdf2Sync(password, salt, iterations, 32, 'sha256'), iv);
    const body = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final(), cipher.getAuthTag()]);
    return JSON.stringify({ iterations, salt: salt.toString('base64'), iv: iv.toString('base64'), data: body.toString('base64') });
}
