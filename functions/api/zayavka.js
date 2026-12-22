// POST /api/zayavka — нова заявка з сайту.
import {
  json, requireEnv, supabase, normalizePhone, kyivToday, verifyTurnstile, notifyTelegram,
} from '../../lib/kapelka.js';

const ERRORS = {
  bad_date: 'Оберіть дату від сьогодні до 30 днів наперед.',
  bad_time: 'Ця година вже минула. Оберіть пізніший час.',
  bad_service: 'Оберіть послугу зі списку.',
  too_many: 'З цього номера вже надіслано кілька заявок. Ми зателефонуємо, або подзвоніть нам.',
  busy: 'Забагато заявок саме зараз. Спробуйте за кілька хвилин або подзвоніть нам.',
};

export async function onRequestPost({ request, env, waitUntil }) {
  requireEnv(env, ['SUPABASE_URL', 'SUPABASE_SERVICE_KEY']);
  const origin = new URL(request.url).origin;
  if (request.headers.get('origin') !== origin) return json({ error: 'Заявку можна надіслати лише з сайту.' }, 403);

  let b;
  try { b = await request.json(); } catch { return json({ error: 'Некоректні дані.' }, 400); }

  // Пастка для ботів: справжня людина це поле не бачить і не заповнює.
  if (b.website) return json({ ok: true, id: 0 });

  const phone = normalizePhone(b.phone);
  if (!phone) return json({ error: 'Вкажіть український номер телефону, наприклад 050 123 45 67.', field: 'phone' }, 400);
  if (b.consent !== true) return json({ error: 'Потрібна згода на обробку даних.', field: 'consent' }, 400);

  const name = String(b.name ?? '').trim().slice(0, 40);
  const via = ['call', 'telegram', 'viber'].includes(b.contact_via) ? b.contact_via : 'call';
  const service = typeof b.service === 'string' && /^[a-z_]{2,30}$/.test(b.service) ? b.service : null;
  let date = null;
  let time = null;
  if (b.date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date) || b.date < kyivToday()) return json({ error: ERRORS.bad_date, field: 'date' }, 400);
    date = b.date;
    if (b.time) {
      if (!/^([01]\d|2[0-3]):00$/.test(b.time)) return json({ error: 'Оберіть час зі списку.', field: 'time' }, 400);
      time = b.time;
    }
  }

  const ip = request.headers.get('cf-connecting-ip');
  if (!(await verifyTurnstile(env, b.token, ip))) {
    return json({ error: 'Не вдалося підтвердити, що ви не робот. Оновіть сторінку й спробуйте ще раз.' }, 400);
  }

  let id;
  try {
    id = await supabase(env, 'rpc/submit_request', {
      key: env.SUPABASE_SERVICE_KEY,
      method: 'POST',
      body: {
        p_name: name, p_phone: phone, p_contact_via: via, p_service_key: service,
        p_desired_date: date, p_desired_time: time,
      },
    });
  } catch (e) {
    const known = ERRORS[e.message];
    if (known) return json({ error: known }, e.message === 'too_many' || e.message === 'busy' ? 429 : 400);
    console.error('submit_request:', e.status, e.code, e.message);
    return json({ error: 'Не вдалося зберегти заявку. Будь ласка, подзвоніть нам.' }, 502);
  }

  waitUntil(notifyTelegram(env, id, origin).catch((e) => console.error('Telegram:', e)));
  return json({ ok: true, id });
}
