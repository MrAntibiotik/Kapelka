// GET /api/config — публічні налаштування для форми й адмінки.
// Тут лише публічний ключ Supabase (anon / publishable): він дає доступ тільки до того,
// що дозволяють правила бази. Секретний ключ сюди не потрапляє.
import { json, requireEnv, loadSiteData, kyivToday } from '../../lib/kapelka.js';

export async function onRequestGet({ env }) {
  requireEnv(env, ['SUPABASE_URL', 'SUPABASE_ANON_KEY']);
  let services = [];
  try {
    services = (await loadSiteData(env)).services
      .filter((s) => s.active)
      .map(({ key, title, price_from }) => ({ key, title, price_from }));
  } catch (e) {
    console.error('config:', e.message);
  }
  return json({
    supabaseUrl: env.SUPABASE_URL,
    supabaseKey: env.SUPABASE_ANON_KEY,
    turnstileSiteKey: env.TURNSTILE_SITE_KEY || null,
    today: kyivToday(),
    services,
  });
}
