// Real DNS yoxlaması. Əvvəl kompüterin öz DNS-i, sonra açıq DNS serverləri sınanır.
import { Resolver } from 'node:dns/promises';
import { randomBytes } from 'node:crypto';
export const TLDS = ['.az', '.com.az', '.net.az', '.org.az', '.info.az', '.biz.az', '.co.az', '.pro.az', '.name.az', '.pp.az', '.int.az'];
const mk = servers => { const r = new Resolver({ timeout: 2500, tries: 2 }); if (servers) r.setServers(servers); return r; };
// Ehtiyat: HTTPS üzərindən DNS (Cloudflare). Adi DNS bağlı olan serverlərdə (məsələn, bəzi bulud hostinqləri) işləyir.
const doh = { resolveNs: async d => {
  let j;
  for (const u of [`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(d)}&type=NS`, `https://dns.google/resolve?name=${encodeURIComponent(d)}&type=NS`]) {
    try { const r = await fetch(u, { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(4000) }); j = await r.json(); break; } catch {}
  }
  if (!j) throw Object.assign(new Error('doh'), { code: 'ETIMEOUT' });
  if (j.Status === 3) throw Object.assign(new Error('nx'), { code: 'ENOTFOUND' });
  if (j.Status !== 0) throw Object.assign(new Error('fail'), { code: 'ESERVFAIL' });
  const ns = (j.Answer || []).filter(a => a.type === 2).map(a => a.data.replace(/\.$/, ''));
  if (!ns.length) throw Object.assign(new Error('nodata'), { code: 'ENODATA' });
  return ns;
} };
const pool = [mk(), mk(['1.1.1.1', '8.8.8.8']), doh], cache = new Map();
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
