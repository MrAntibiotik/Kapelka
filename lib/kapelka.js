// Спільний код функцій Cloudflare Pages: звернення до Supabase, перевірки, повідомлення в Telegram.

export const SERVICE_BY_PATH = {
  '/vyvedennya-iz-zapoyu/': 'zapiy',
  '/krapelnytsya-vid-pokhmillya/': 'pokhmillya',
  '/narkoloh-dodomu/': 'dodomu',
  '/statsionar/': 'statsionar',
};

export function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
  });
}

export function requireEnv(env, names) {
  const missing = names.filter((n) => !env[n]);
  if (missing.length) throw new Error(`Не задано змінні середовища: ${missing.join(', ')}`);
}

// Нові ключі Supabase (sb_publishable_…, sb_secret_…) передаються лише в apikey;
// старі JWT-ключі (eyJ…) — ще й у Authorization.
function keyHeaders(key) {
  const h = { apikey: key };
  if (key.startsWith('eyJ')) h.authorization = `Bearer ${key}`;
  return h;
}

export async function supabase(env, path, { key, method = 'GET', body } = {}) {
  const res = await fetch(`${env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/${path}`, {
    method,
    headers: { ...keyHeaders(key), 'content-type': 'application/json', accept: 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const err = new Error(data?.message || `Supabase ${res.status}`);
    err.status = res.status;
    err.code = data?.code;
    throw err;
  }
  return data;
}

// Послуги й тексти сайту. Кеш на 60 секунд (CONTENT_CACHE_SECONDS) у межах одного екземпляра функції,
// щоб не звертатися до бази на кожен перегляд сторінки.
let cache = { at: 0, data: null };
export async function loadSiteData(env, { fresh = false } = {}) {
  const ttl = Number(env.CONTENT_CACHE_SECONDS ?? 60) * 1000;
  if (!fresh && cache.data && Date.now() - cache.at < ttl) return cache.data;
  const [content, services] = await Promise.all([
    supabase(env, 'content?select=key,value', { key: env.SUPABASE_ANON_KEY }),
    supabase(env, 'services?select=key,title,price_from,active,sort&order=sort', { key: env.SUPABASE_ANON_KEY }),
  ]);
  const data = { content: Object.fromEntries(content.map((r) => [r.key, r.value])), services };
  cache = { at: Date.now(), data };
  return data;
}

// Телефон: приймаємо 0XXXXXXXXX, 380XXXXXXXXX, +380XXXXXXXXX з пробілами, дужками, дефісами.
export function normalizePhone(raw) {
  const digits = String(raw ?? '').replace(/[\s()\-.]/g, '');
  let m;
  if ((m = digits.match(/^\+?380(\d{9})$/))) return `+380${m[1]}`;
  if ((m = digits.match(/^0(\d{9})$/))) return `+380${m[1]}`;
  return null;
}

export function formatPhone(p) {
  const m = /^\+380(\d{2})(\d{3})(\d{2})(\d{2})$/.exec(p || '');
  return m ? `+380 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : p;
}

export function formatPrice(n) {
  return Number(n).toLocaleString('uk-UA').replace(/\s/g, '\u00a0');
}

export function kyivToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' }).format(new Date());
}

export async function verifyTurnstile(env, token, ip) {
  if (!env.TURNSTILE_SECRET_KEY) return true; // захист не налаштовано (лише для локальної перевірки)
  if (!token) return false;
  const form = new FormData();
  form.append('secret', env.TURNSTILE_SECRET_KEY);
  form.append('response', token);
  if (ip) form.append('remoteip', ip);
  const url = env.TURNSTILE_VERIFY_URL || 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
  const res = await fetch(url, { method: 'POST', body: form });
  const data = await res.json().catch(() => ({}));
  return data.success === true;
}

// Повідомлення без персональних даних: лише номер заявки й посилання на адмінку.
export async function notifyTelegram(env, id, origin) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return;
  const api = env.TELEGRAM_API || 'https://api.telegram.org';
  const res = await fetch(`${api}/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      chat_id: env.TELEGRAM_CHAT_ID,
      text: `🆕 Нова заявка №${id}\nВідкрити: ${origin}/admin/`,
      disable_web_page_preview: true,
    }),
  });
  if (!res.ok) console.error('Telegram:', res.status, await res.text());
}
