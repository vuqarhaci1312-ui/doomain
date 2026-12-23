// doomain.az: real DNS axtarışı və öz online.az hesabınızın idarəsi. Node 18.14+: node server.mjs
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { TLDS, lookup } from './lib/dns.mjs';
import { online, err } from './lib/online.mjs';
const PORT = Number(process.env.PORT || 3000), HOSTS = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
const IMG = { '/img/logo.webp': 'logo.webp', '/img/intro.webp': 'intro.webp' }; // yalnız bu şəkillər verilir

const api = {
  ...online,
  'GET search': async (_, q) => {
    const n = (q.get('q') || '').toLowerCase();
    if (n.length < 3 || n.length > 63) throw err(422, 'Ad 3–63 simvol olmalıdır.');
    if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(n) || n.includes('--')) throw err(422, 'Yalnız latın hərfləri, rəqəm və tək defis yazın. Defis əvvəldə və sonda ola bilməz.');
    return { results: await Promise.all(TLDS.map(async t => ({ domain: n + t, ...await lookup(n + t) }))) };
  }
};
http.createServer(async (req, res) => {
  const send = (c, type, b) => { res.writeHead(c, { 'content-type': type + '; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff' }); res.end(b); };
  const json = (c, o) => send(c, 'application/json', JSON.stringify(o));
  try {
    if (!HOSTS.includes(req.headers.host)) return json(403, { error: 'Yalnız lokal giriş.' });
    const u = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && u.pathname === '/') return send(200, 'text/html', await readFile(new URL('./public/index.html', import.meta.url)));
    if (req.method === 'GET' && Object.hasOwn(IMG, u.pathname)) { res.writeHead(200, { 'content-type': 'image/webp', 'cache-control': 'public, max-age=3600', 'x-content-type-options': 'nosniff' }); return res.end(await readFile(new URL('./public/img/' + IMG[u.pathname], import.meta.url))); }
    const f = u.pathname.startsWith('/api/') && Object.hasOwn(api, `${req.method} ${u.pathname.slice(5)}`) && api[`${req.method} ${u.pathname.slice(5)}`];
    if (!f) return json(404, { error: 'Tapılmadı.' });
    if (req.headers['x-app'] !== 'doomain') return json(403, { error: 'Sorğu qəbul edilmədi.' });
    let raw = ''; for await (const c of req) { raw += c; if (raw.length > 2e4) throw err(413, 'Sorğu çox böyükdür.'); }
    let b = {}; if (raw) try { b = JSON.parse(raw); } catch { throw err(400, 'JSON düzgün deyil.'); }
    json(200, await f(b, u.searchParams));
  } catch (e) { const ok = typeof e.code === 'number'; if (!ok) console.error(e); json(ok ? e.code : 500, { error: ok ? e.message : 'Daxili xəta.' }); }
}).listen(PORT, '127.0.0.1', () => console.log(`\ndoomain.az hazırdır: http://localhost:${PORT}\nDayandırmaq üçün Ctrl+C basın.\n`));
