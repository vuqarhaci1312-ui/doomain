// online.az ilə əlaqə: istifadəçinin öz hesabı. Dəyişikliklər domen adı ilə təsdiqlənir. Şifrə saxlanmır.
import { isIP } from 'node:net';
import { S } from './session.mjs';
export const err = (code, message) => Object.assign(new Error(message), { code });
const BASE = process.env.ONLINE_AZ_BASE || 'https://online.az';
// Hər sorğunun öz sessiyası (lib/session.mjs). Ümumi, paylaşılan sessiya yoxdur.
const J = () => S().jar, reset = () => { S().jar = new Map(); };
const dec = s => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const text = h => dec(h.replace(/<(script|style|select)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/(tr|p|div|table|h\d|li)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[^\S\n]+/g, ' ').replace(/ ?\n[\s]*/g, '\n').trim();
const attr = (tag, n) => { const m = tag.match(new RegExp(`(?:^|\\s)${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i')); return m ? dec(m[1] ?? m[2]) : ''; };
const signedIn = h => /r=site\/logout/.test(h);

async function call(route, { method = 'GET', query = {}, form } = {}) {
  let url = new URL(BASE + '/'), body = form && new URLSearchParams(form).toString(), hops = 0;
  url.search = '?r=' + route + Object.entries(query).map(([k, v]) => `&${k}=${encodeURIComponent(v)}`).join('');
  const t = Date.now(), first = method;
  for (;;) {
    const headers = { cookie: [...J()].map(([k, v]) => `${k}=${v}`).join('; ') };
    if (body) headers['content-type'] = 'application/x-www-form-urlencoded';
    let r;
    try { r = await fetch(url, { method, headers, body, redirect: 'manual', signal: AbortSignal.timeout(20000) }); } catch { throw err(502, 'online.az cavab vermədi.'); }
    for (const c of r.headers.getSetCookie()) { const p = c.split(';')[0], i = p.indexOf('='); J().set(p.slice(0, i), p.slice(i + 1)); }
    const loc = r.headers.get('location');
    if (r.status >= 300 && r.status < 400 && loc && hops < 5) {
      url = new URL(loc, url);
      if (url.origin !== new URL(BASE).origin) throw err(502, 'Kənar ünvana yönləndirmə dayandırıldı.');
      hops++; method = 'GET'; body = undefined; continue;
    }
    const html = await r.text();
    const log = S().log; log.unshift({ method: first, route, fields: Object.keys({ ...query, ...form }), status: r.status, type: (r.headers.get('content-type') || '').split(';')[0], redirects: hops, bytes: html.length, ms: Date.now() - t });
    log.length = Math.min(log.length, 50);
    if (r.status >= 400) throw err(502, `online.az ${r.status} qaytardı.`);
    return html;
  }
}
const page = async (route, o) => { if (!J().size) throw err(401, 'Əvvəlcə daxil olun.'); return call(route, o); };
const full = async (route, o) => { const h = await page(route, o); if (!signedIn(h)) { reset(); throw err(401, 'Sessiya bitib, yenidən daxil olun.'); } return h; };
const pid = v => { if (!/^\d{1,12}$/.test(v || '')) throw err(400, 'Domen ID düzgün deyil.'); return v; };
// Dəyişiklikdən əvvəl: ID və domen adı hesabdakı siyahıda uyğun gəlməli, istifadəçi domen adını özü yazmalıdır.
async function own(b) {
  const id = pid(String(b.id ?? '')), x = (await online['GET domains']()).domains.find(d => d.id === id);
  if (!x) throw err(404, 'Bu domen hesabınızda yoxdur.');
  if (String(b.confirm ?? '').trim().toLowerCase() !== x.domain.toLowerCase()) throw err(422, 'Təsdiq üçün domen adını düzgün yazın: ' + x.domain);
  return { id, ...x };
}
const fields = h => [...h.matchAll(/<input\b[^>]*>/gi)].map(m => m[0]).filter(t => attr(t, 'name') && !/^(submit|button)$/i.test(attr(t, 'type'))).map(t => [attr(t, 'name'), attr(t, 'value')]);
const nsForm = async id => fields(await page('account/setns', { method: 'POST', form: { product: id } }));
// Host forması: yeni host üçün setHost, mövcud host üçün updateHost açılır. Açmaq heç nəyi dəyişmir.
const hostForm = (id, name) => name ? page('account/updateHost', { method: 'POST', form: { product: id, hostname: name } }) : page('account/setHost', { method: 'POST', form: { product: id } });
const ipsOf = f => f.filter(([k, v]) => /^Host\[ip_\d+\]$/.test(k) && v.trim()).map(([, v]) => v.trim());
const same = (a, b) => [...a].sort().join() === [...b].sort().join();
const nsOf = f => f.filter(([k, v]) => /^ns\[\d+\]$/.test(k) && v).map(([, v]) => v.toLowerCase());
const parse = h => { try { return JSON.parse(h); } catch { throw err(502, 'online.az gözlənilməz cavab verdi. Nəticəni saytın özündə yoxlayın.'); } };
const HOST = /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;
const SETTINGS = ['orderhistory', 'contracthistory', 'emails'];

export const online = {
  'POST login': async b => {
    if (!b.username || !b.password) throw err(400, 'İstifadəçi adı və şifrə yazın.');
    reset();
    const h = await call('site/login', { method: 'POST', form: { 'LoginForm[username]': b.username, 'LoginForm[password]': b.password } });
    if (!signedIn(h)) { reset(); throw err(422, 'online.az girişi qəbul etmədi.'); }
    return { ok: true };
  },
  'POST logout': async () => { try { if (J().size) await call('site/logout'); } finally { reset(); } return { ok: true }; },
  'GET domains': async () => {
    const h = await full('account/domains'), domains = [];
    for (const [, row] of h.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const id = row.match(/data-id\s*=\s*["'](\d+)["']/i)?.[1], cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(m => text(m[1]));
      const i = cells.findIndex(c => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(c));
      if (id && i >= 0) domains.push({ id, domain: cells[i], expires: cells.find(c => /^\d{4}-\d\d-\d\d$/.test(c)) || '', status: cells[i + 2] || '', hosts: [...row.matchAll(/<a\b[^>]*>/gi)].map(m => attr(m[0], 'data-host')).filter(Boolean) });
    }
    return { domains };
  },
  // Yalnız formanı açır: "modify" göndərilmir, ona görə heç nə yadda saxlanmır.
  'GET nameservers': async (_, q) => { const h = await page('account/setns', { method: 'POST', form: { product: pid(q.get('id')) } }); return { text: [...h.matchAll(/<input\b[^>]*>/gi)].map(m => m[0]).filter(t => /^ns\[\d+\]$/.test(attr(t, 'name'))).map(t => attr(t, 'value')).filter(Boolean).join('\n') }; },
  'GET dnssec': async (_, q) => ({ text: text(await page('account/dnssec', { query: { id: pid(q.get('id')) } })) }),
  'GET history': async (_, q) => ({ text: text(await page('account/history', { query: { id: pid(q.get('id')) } })) }),
  'GET epp': async (_, q) => { const d = q.get('domain') || ''; if (!/^[a-z0-9.-]{3,80}$/i.test(d)) throw err(400, 'Domen adı düzgün deyil.'); return { text: text(await page('account/eppstatusdata', { query: { id: d } })) }; },
  'GET section': async (_, q) => {
    const p = q.get('page'); if (!SETTINGS.includes(p)) throw err(400, 'Belə bölmə yoxdur.');
    const h = await full('account/settings', { query: { page: p } });
    const menu = Math.max(...['ownerinfo', 'securitysettings', 'domaindefaults', ...SETTINGS].map(x => h.lastIndexOf('page=' + x))), a = h.indexOf('</ul>', menu), z = h.lastIndexOf('page=privacy');
    return { text: text(h.slice(a < 0 ? 0 : a + 5, z > a ? h.lastIndexOf('<', z) : undefined)) };
  },
  'POST nameservers': async b => {
    const ns = (Array.isArray(b.ns) ? b.ns : []).map(x => String(x).trim().toLowerCase()).filter(Boolean);
    if (ns.length < 2 || ns.length > 13 || new Set(ns).size < ns.length || !ns.every(x => HOST.test(x))) throw err(422, '2–13 fərqli server yazın, məsələn ns1.example.az.');
    const { id } = await own(b), f = await nsForm(id), slots = f.filter(([k]) => /^ns\[\d+\]$/.test(k)).map(([k]) => k);
    if (slots.length < ns.length || !f.some(([k]) => k === 'modify')) throw err(502, 'online.az formasının quruluşu dəyişib, heç nə göndərilmədi.');
    const form = { ...Object.fromEntries(f), product: id }; slots.forEach((k, i) => { form[k] = ns[i] ?? ''; });
    const before = nsOf(f), answer = text(await page('account/setns', { method: 'POST', form })), now = nsOf(await nsForm(id));
    return { saved: same(now, ns), before, now, answer: answer.slice(0, 600) };
  },
  'GET hostform': async (_, q) => {
    const name = q.get('name') || '', h = await hostForm(pid(q.get('id')), name), f = fields(h), n = f.find(([k]) => k === 'Host[hostname]');
    return { text: text(h), hints: [...h.matchAll(/<input\b[^>]*>/gi)].map(m => attr(m[0], 'placeholder')).filter((x, i, a) => x && a.indexOf(x) === i), name: n?.[1] || name, ips: ipsOf(f) };
  },
  'POST host': async b => {
    const name = String(b.name ?? '').trim().toLowerCase(), old = String(b.current ?? ''), ips = (Array.isArray(b.ips) ? b.ips : []).map(x => String(x).trim()).filter(Boolean);
    if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/.test(name)) throw err(422, 'Host adı düzgün deyil.');
    if (!ips.length || ips.length > 13 || new Set(ips).size < ips.length || !ips.every(x => isIP(x))) throw err(422, '1–13 fərqli IP ünvanı yazın.');
    const x = await own(b);
    if (old && !x.hosts.includes(old)) throw err(404, 'Bu host siyahıda yoxdur.');
    if (!old && x.hosts.some(h => h.toLowerCase() === name)) throw err(409, 'Bu host artıq var, onu “Dəyiş” ilə yeniləyin.');
    const f = fields(await hostForm(x.id, old)), slots = f.filter(([k]) => /^Host\[ip_\d+\]$/.test(k)).map(([k]) => k);
    if (slots.length < ips.length || !f.some(([k]) => k === 'modify')) throw err(502, 'online.az formasının quruluşu dəyişib, heç nə göndərilmədi.');
    const form = { ...Object.fromEntries(f), product: x.id }; slots.forEach((k, i) => { form[k] = ips[i] ?? ''; });
    if (old) delete form['Host[hostname]']; else form['Host[hostname]'] = name; // online.az-ın öz səhifəsi də yeniləyəndə adı göndərmir
    const answer = text(await page(old ? 'account/updateHost' : 'account/setHost', { method: 'POST', form }));
    const now = (await online['GET domains']()).domains.find(d => d.id === x.id)?.hosts || [], full = [name, name + '.' + x.domain.toLowerCase(), name.replace('.' + x.domain.toLowerCase(), '')];
    const saved = old ? same(ipsOf(fields(await hostForm(x.id, old))), ips) : now.some(h => full.includes(h.toLowerCase()));
    return { saved, hosts: now, answer: answer.slice(0, 600) };
  },
  'POST host-delete': async b => {
    const x = await own(b), name = String(b.current ?? ''); if (!x.hosts.includes(name)) throw err(404, 'Bu host siyahıda yoxdur.');
    const a = text(await page('account/deleteHost', { method: 'POST', form: { product: x.id, hostname: name } }));
    return { saved: a === 'ok', answer: a === 'used' ? 'Host hazırda istifadə olunur, ona görə silinmədi.' : a.slice(0, 600) };
  },
  'POST dnssec': async b => {
    const tag = String(b.keyTag ?? ''), dt = String(b.digestType ?? ''), dg = String(b.digest ?? '').trim();
    if (!/^\d{1,5}$/.test(tag) || +tag > 65535 || !/^\d{1,3}$/.test(String(b.alg ?? '')) || !['1', '2', '4'].includes(dt) || !/^[0-9a-f]+$/i.test(dg) || dg.length !== { 1: 40, 2: 64, 4: 96 }[dt]) throw err(422, 'DS qeydi düzgün deyil. Digest uzunluğu növünə uyğun olmalıdır.');
    const { id } = await own(b), a = parse(await page('account/addDnsSec', { method: 'POST', query: { productId: id }, form: { keyTag: tag, alg: b.alg, digestType: dt, digest: dg } }));
    return { saved: a.status === 'ok', answer: JSON.stringify(a) };
  },
  'POST dnssec-remove': async b => {
    const tag = String(b.keyTag ?? ''); if (!/^\d{1,5}$/.test(tag)) throw err(422, 'Key tag yazın.');
    const { id } = await own(b); await page('account/removeDnsSec', { method: 'POST', query: { productId: id, keyTag: tag }, form: {} });
    return { answer: text(await page('account/dnssec', { query: { id } })) };
  },
  'POST transfer': async b => {
    if (![1, 2, 3, 5, 7].includes(+b.days)) throw err(422, 'Müddəti seçin.');
    const { id } = await own(b), a = parse(await page('account/settransferpassword', { method: 'POST', form: { product_id: id, days: +b.days, force: b.force ? 1 : 0 } }));
    return { saved: a.ok === true, needConfirm: !!a.need_confirm, answer: JSON.stringify(a, null, 1) };
  },
  'GET log': async () => ({ log: S().log })
};
