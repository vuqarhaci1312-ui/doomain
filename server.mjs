// doomain.az lokal server. Node 18.14+: node server.mjs
import http from 'node:http';
import { makeHandler } from './app.mjs';
const PORT = Number(process.env.PORT || 3000);
http.createServer(makeHandler(PORT)).listen(PORT, '127.0.0.1', () => console.log(`\ndoomain.az hazırdır: http://localhost:${PORT}\nDayandırmaq üçün Ctrl+C basın.\n`));
