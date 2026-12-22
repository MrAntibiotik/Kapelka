// GET /api/slots?date=YYYY-MM-DD — години, на які вже є підтверджений запис (без даних людей).
import { json, requireEnv, supabase, kyivToday } from '../../lib/kapelka.js';

export async function onRequestGet({ request, env }) {
  requireEnv(env, ['SUPABASE_URL', 'SUPABASE_SERVICE_KEY']);
  const date = new URL(request.url).searchParams.get('date') || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < kyivToday()) return json({ busy: [] });
  try {
    const busy = await supabase(env, 'rpc/busy_hours', {
      key: env.SUPABASE_SERVICE_KEY, method: 'POST', body: { p_date: date },
    });
    return json({ busy: busy || [] });
  } catch (e) {
    console.error('busy_hours:', e.message);
    return json({ busy: [] });
  }
}
