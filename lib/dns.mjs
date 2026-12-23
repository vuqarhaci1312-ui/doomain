// Real DNS yoxlaması. Əvvəl kompüterin öz DNS-i, sonra açıq DNS serverləri sınanır.
import { Resolver } from 'node:dns/promises';
import { randomBytes } from 'node:crypto';
export const TLDS = ['.az', '.com.az', '.net.az', '.org.az', '.info.az', '.biz.az', '.co.az', '.pro.az', '.name.az', '.pp.az', '.int.az'];
const mk = servers => { const r = new Resolver({ timeout: 2500, tries: 2 }); if (servers) r.setServers(servers); return r; };
const pool = [mk(), mk(['1.1.1.1', '8.8.8.8'])], cache = new Map();
const cached = (k, ms, f) => { const c = cache.get(k); if (c && c.t > Date.now()) return c.v; if (cache.size > 5000) cache.clear(); const v = f(); cache.set(k, { v, t: Date.now() + ms }); return v; };
const ask = (r, d) => r.resolveNs(d).then(ns => ({ code: 'OK', ns }), e => ({ code: e.code, ns: [] }));
const fake = () => 'x' + randomBytes(10).toString('hex');
// Nəzarət: mövcud online.az tapılmalı, uydurma ad tapılmamalıdır. Əks halda nəticə "bilinmir" olur.
const working = () => cached('dns', 3e4, async () => { for (const r of pool) { const [a, b] = await Promise.all([ask(r, 'online.az'), ask(r, fake() + '.az')]); if (a.code === 'OK' && b.code === 'ENOTFOUND') return r; } return null; });
const strict = t => cached('tld' + t, 6e5, async () => { const r = await working(); return !!r && (await ask(r, fake() + t)).code === 'ENOTFOUND'; });
export const lookup = d => cached(d, 6e4, async () => {
  const r = await working(); if (!r) return { status: 'unknown', ns: [] };
  const a = await ask(r, d), t = d.slice(d.indexOf('.'));
  return { ns: a.ns, status: a.code === 'OK' ? 'taken' : a.code === 'ENOTFOUND' ? 'free' : a.code === 'ENODATA' && await strict(t) ? 'taken' : 'unknown' };
});
