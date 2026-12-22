// Лише для локальної перевірки: імітує адресу Supabase (/rest/v1 → PostgREST, /auth/v1 → Auth).
// Як і Kong у Supabase, підставляє ключ apikey в Authorization, якщо його немає.
import http from 'node:http';
const routes = [['/rest/v1', 3000], ['/auth/v1', 9999]];
http.createServer((req, res) => {
  const r = routes.find(([p]) => req.url.startsWith(p));
  if (!r) { res.writeHead(404).end(); return; }
  const headers = { ...req.headers, host: '127.0.0.1' };
  if (!headers.authorization && headers.apikey) headers.authorization = `Bearer ${headers.apikey}`;
  const cors = { 'access-control-allow-origin': req.headers.origin || '*', 'access-control-allow-headers': '*',
    'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS', 'access-control-expose-headers': '*' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors).end(); return; }
  const up = http.request({ host: '127.0.0.1', port: r[1], path: req.url.slice(r[0].length) || '/', method: req.method, headers },
    (u) => { res.writeHead(u.statusCode, { ...u.headers, ...cors }); u.pipe(res); });
  up.on('error', (e) => { res.writeHead(502).end(String(e)); });
  req.pipe(up);
}).listen(54321, '127.0.0.1', () => console.log('gateway :54321'));
