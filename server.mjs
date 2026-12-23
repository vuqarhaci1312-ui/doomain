// doomain.az server. Kompüterdə: node server.mjs. Vercel bu faylı özü tapıb işə salır.
import http from 'node:http';
import { makeHandler } from './lib/handler.mjs';
import { PUBLIC } from './lib/session.mjs';
const PORT = Number(process.env.PORT || 3000);
const server = http.createServer(makeHandler(PORT));
// Kompüterdə yalnız bu kompüterdən açılır; Vercel-də platforma özü qəbul edir.
if (PUBLIC) server.listen(PORT, () => console.log(`doomain.az: ${PORT}`));
else server.listen(PORT, '127.0.0.1', () => console.log(`\ndoomain.az hazırdır: http://localhost:${PORT}\nDayandırmaq üçün Ctrl+C basın.\n`));
