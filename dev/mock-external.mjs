// Лише для локальної перевірки: підробні Telegram Bot API і Cloudflare Turnstile.
// Записує все, що надійшло, у GET /log.
import http from 'node:http';
const log = [];
http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    if (req.url === '/log') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(log)); return; }
    log.push({ url: req.url, body });
    if (req.url.startsWith('/turnstile')) {
      const ok = body.includes('pass-token');
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ success: ok }));
      return;
    }
    res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":true}');
  });
}).listen(8790, '127.0.0.1', () => console.log('mock :8790'));
