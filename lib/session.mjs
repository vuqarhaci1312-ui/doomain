// Hər ziyarətçinin öz online.az sessiyası. Serverdə heç nə saxlanmır: online.az cookie-ləri
// AES-256-GCM ilə şifrələnib ziyarətçinin öz brauzerində HttpOnly cookie kimi qalır.
// Açarı yalnız server bilir, ona görə cookie-ni nə oxumaq, nə də dəyişmək olur.
import { AsyncLocalStorage } from 'node:async_hooks';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export const als = new AsyncLocalStorage();
export const S = () => als.getStore();
export const PUBLIC = !!process.env.VERCEL || process.env.NODE_ENV === 'production';
const TTL = 8 * 3600e3; // 8 saat hərəkətsizlikdən sonra sessiya bitir

const secret = process.env.SESSION_SECRET || '';
// Lokal işə salmada açar yoxdursa, hər dəfə yenisi yaradılır. İnternetdə SESSION_SECRET mütləqdir.
const key = secret.length >= 32 ? createHash('sha256').update(secret).digest() : PUBLIC ? null : randomBytes(32);
export const hasKey = () => !!key;

export function seal({ id, jar }) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(JSON.stringify({ t: Date.now(), id, j: [...jar] })), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}

export function unseal(s) {
  if (!key || !s) return null;
  try {
    const b = Buffer.from(s, 'base64url'), d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    const o = JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString());
    return Date.now() - o.t < TTL && typeof o.id === 'string' ? { id: o.id, jar: new Map(o.j) } : null;
  } catch { return null; }
}

export const newId = () => randomBytes(16).toString('hex');
export const MAX_AGE = TTL / 1000;
