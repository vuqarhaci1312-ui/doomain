// doomain.az sorğu emalçısı: həm lokal server (server.mjs), həm də Vercel (api/index.mjs) bunu işlədir.
import { readFile } from 'node:fs/promises';
import { TLDS, lookup } from './lib/dns.mjs';
import { online, err } from './lib/online.mjs';
import { als, seal, unseal, hasKey, newId, MAX_AGE, PUBLIC } from './lib/session.mjs';

const IMG = { '/img/logo.webp': 'logo.webp', '/img/intro.webp': 'intro.webp' }; // yalnız bu şəkillər verilir
// online.az idarəsinə kimin girə biləcəyi (vergüllə). Boşdursa, hər kəs öz hesabı ilə girə bilər.
const ALLOWED_USERS = (process.env.ALLOWED_USERS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
const logs = new Map(); // sessiya → sorğu jurnalı (yalnız bu server nüsxəsinin yaddaşında, ən yaxşı halda)

const api = {
  ...online,
  'POST login': async (b, q) => {
    if (ALLOWED_USERS.length && !ALLOWED_USERS.includes(String(b.username ?? '').trim().toLowerCase())) throw err(403, 'Bu saytda yalnız sahibinin hesabı ilə giriş mümkündür.');
    return online['POST login'](b, q);
  },
  'GET search': async (_, q) => {
    const n = (q.get('q') || '').toLowerCase();
    if (n.length < 3 || n.length > 63) throw err(422, 'Ad 3–63 simvol olmalıdır.');
    if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(n) || n.includes('--')) throw err(422, 'Yalnız latın hərfləri, rəqəm və tək defis yazın. Defis əvvəldə və sonda ola bilməz.');
    return { results: await Promise.all(TLDS.map(async t => ({ domain: n + t, ...await lookup(n + t) }))) };
  }
};

// İcazə verilən ünvanlar: localhost, Vercel-in öz ünvanları və ALLOWED_HOSTS (öz domeniniz üçün).
function allowedHosts(port) {
  const h = new Set();
  if (port) { h.add(`localhost:${port}`); h.add(`127.0.0.1:${port}`); }
  for (const v of [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL, ...(process.env.ALLOWED_HOSTS || '').split(',')])
    if (v && v.trim()) h.add(v.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, ''));
  return h;
}

export function makeHandler(port) {
  const HOSTS = allowedHosts(port);
  return async (req, res) => {
    const secure = PUBLIC && (req.headers['x-forwarded-proto'] || 'https') === 'https';
    const base = { 'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', ...(secure ? { 'strict-transport-security': 'max-age=31536000' } : {}) };
    const send = (c, type, b, extra = {}) => { res.writeHead(c, { ...base, 'content-type': type + '; charset=utf-8', 'cache-control': 'no-store', ...extra }); res.end(b); };
    const json = (c, o, extra) => send(c, 'application/json', JSON.stringify(o), extra);
    try {
      const host = String(req.headers.host || '').toLowerCase();
      if (!HOSTS.has(host)) return json(403, { error: 'Bu ünvandan giriş qəbul edilmir. Öz domeninizi ALLOWED_HOSTS-a əlavə edin.' });
      const u = new URL(req.url, 'http://x');
      if (req.method === 'GET' && u.pathname === '/') return send(200, 'text/html', await readFile(new URL('./public/index.html', import.meta.url)));
      if (req.method === 'GET' && Object.hasOwn(IMG, u.pathname)) { res.writeHead(200, { ...base, 'content-type': 'image/webp', 'cache-control': 'public, max-age=86400' }); return res.end(await readFile(new URL('./public/img/' + IMG[u.pathname], import.meta.url))); }
      const key = `${req.method} ${u.pathname.slice(5)}`, f = u.pathname.startsWith('/api/') && Object.hasOwn(api, key) && api[key];
      if (!f) return json(404, { error: 'Tapılmadı.' });
      // Başqa saytdan göndərilən sorğulara qarşı: xüsusi başlıq və eyni mənbə
      if (req.headers['x-app'] !== 'doomain') return json(403, { error: 'Sorğu qəbul edilmədi.' });
      const origin = req.headers.origin; if (origin && !HOSTS.has(origin.replace(/^https?:\/\//, '').toLowerCase())) return json(403, { error: 'Sorğu qəbul edilmədi.' });
      if (key !== 'GET search' && !hasKey()) throw err(500, 'Serverdə SESSION_SECRET qurulmayıb (ən azı 32 simvol). README-yə baxın.');

      let b = {};
      if (req.method !== 'GET') {
        if (req.body !== undefined && req.body !== null) b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body; // Vercel gövdəni özü oxuyur
        else { let raw = ''; for await (const c of req) { raw += c; if (raw.length > 2e4) throw err(413, 'Sorğu çox böyükdür.'); } if (raw) try { b = JSON.parse(raw); } catch { throw err(400, 'JSON düzgün deyil.'); } }
      }

      // Ziyarətçinin öz sessiyası
      const cookie = /(?:^|;\s*)s=([A-Za-z0-9_-]+)/.exec(req.headers.cookie || '')?.[1];
      const opened = unseal(cookie), sess = opened || { id: newId(), jar: new Map() };
      if (!logs.has(sess.id)) { if (logs.size > 500) logs.clear(); logs.set(sess.id, []); }
      const store = { jar: sess.jar, log: logs.get(sess.id) }, before = JSON.stringify([...sess.jar]);
      let out, code = 200;
      try { out = await als.run(store, () => f(b, u.searchParams)); }
      catch (e) { const ok = typeof e.code === 'number'; if (!ok) console.error(e); code = ok ? e.code : 500; out = { error: ok ? e.message : 'Daxili xəta.' }; }
      const attrs = `; Path=/; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;
      // Cookie yalnız sessiya dəyişəndə yazılır; aktiv sessiya hər sorğuda yenilənir ki, 8 saatlıq müddət uzansın.
      const changed = JSON.stringify([...store.jar]) !== before, extra = store.jar.size && (changed || opened) ? { 'set-cookie': `s=${seal({ id: sess.id, jar: store.jar })}; Max-Age=${MAX_AGE}${attrs}` }
        : !store.jar.size && cookie ? { 'set-cookie': `s=; Max-Age=0${attrs}` } : {};
      return json(code, out, extra);
    } catch (e) { const ok = typeof e.code === 'number'; if (!ok) console.error(e); json(ok ? e.code : 500, { error: ok ? e.message : 'Daxili xəta.' }); }
  };
}
