// Підставляє ціни, телефон, адресу, дані лікаря тощо з бази прямо в HTML сторінок,
// щоб їх бачили і люди, і Google. Якщо база недоступна, сторінка віддається як є.
import { loadSiteData, formatPhone, formatPrice, SERVICE_BY_PATH } from '../lib/kapelka.js';

const PHONE_RE = /^\+380\d{9}$/;

export async function onRequest({ request, env, next }) {
  const res = await next();
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.pathname.startsWith('/admin') || url.pathname.startsWith('/api')) return res;
  if (!(res.headers.get('content-type') || '').includes('text/html')) return res;

  let data;
  try {
    data = await loadSiteData(env);
  } catch (e) {
    console.error('Вміст сайту з бази не завантажено:', e.message);
    return res;
  }
  const c = data.content;
  const prices = Object.fromEntries(data.services.map((s) => [s.key, s.price_from]));
  const phone = PHONE_RE.test(c.phone || '') ? c.phone : null;
  const tg = /^https:\/\/t\.me\/[A-Za-z0-9_+\/-]*$/.test(c.telegram_url || '') ? c.telegram_url : null;
  const pagePrice = prices[SERVICE_BY_PATH[url.pathname]];

  const text = {
    ...c,
    phone_display: phone ? formatPhone(phone) : null,
  };
  // Заміни в meta description і JSON-LD (там немає розмітки, лише текст).
  const tokens = [
    ['+380000000000', phone],
    ['[ціна]', pagePrice != null ? formatPrice(pagePrice) : null],
    ['[час]', c.arrival_time],
    ['[адреса]', c.address],
  ].filter(([, v]) => v);
  const applyTokens = (s, escapeJson) => tokens.reduce((acc, [from, to]) => {
    const val = escapeJson ? JSON.stringify(to).slice(1, -1).replace(/</g, '\\u003c') : to;
    return acc.split(from).join(val);
  }, s);

  let ld = '';
  return new HTMLRewriter()
    .on('[data-k]', {
      element(el) {
        const v = text[el.getAttribute('data-k')];
        if (v) el.setInnerContent(v);
      },
    })
    .on('[data-price]', {
      element(el) {
        const v = prices[el.getAttribute('data-price')];
        if (v != null) el.setInnerContent(formatPrice(v));
      },
    })
    .on('a[href^="tel:"]', { element(el) { if (phone) el.setAttribute('href', `tel:${phone}`); } })
    .on('a[href^="viber://"]', {
      element(el) { if (phone) el.setAttribute('href', `viber://chat?number=${encodeURIComponent(phone)}`); },
    })
    .on('a[href^="https://t.me/"]', { element(el) { if (tg) el.setAttribute('href', tg); } })
    .on('meta[name="description"]', {
      element(el) { el.setAttribute('content', applyTokens(el.getAttribute('content') || '', false)); },
    })
    .on('script[type="application/ld+json"]', {
      text(t) {
        ld += t.text;
        if (t.lastInTextNode) { t.replace(applyTokens(ld, true), { html: true }); ld = ''; } else t.remove();
      },
    })
    .transform(res);
}
