// Адмінка KAPELKA: заявки, підтвердження часу, розклад, ціни й тексти.
(async () => {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const msgEl = $('#msg');
  const say = (text, kind = 'ok') => { msgEl.textContent = text; msgEl.className = `admin-msg ${kind}`; };
  const clearMsg = () => { msgEl.textContent = ''; msgEl.className = 'admin-msg'; };

  // ---------- Час за Києвом, незалежно від часового поясу пристрою ----------
  const TZ = 'Europe/Kyiv';
  const partsOf = (d) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(d).map((p) => [p.type, p.value]));
  const kyivInput = (d) => { const p = partsOf(d); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; };
  const kyivDate = (d) => kyivInput(d).slice(0, 10);
  const offsetMs = (d) => { const p = partsOf(d); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(d.getTime() / 60000) * 60000; };
  function kyivToISO(local) { // 'YYYY-MM-DDTHH:MM' за Києвом → ISO UTC
    const [date, time] = local.split('T');
    const [y, m, d] = date.split('-').map(Number);
    const [hh, mm] = time.split(':').map(Number);
    const guess = Date.UTC(y, m - 1, d, hh, mm);
    let t = guess - offsetMs(new Date(guess));
    t = guess - offsetMs(new Date(t));
    return new Date(t).toISOString();
  }
  const fmtDateTime = (iso) => new Date(iso).toLocaleString('uk-UA', { timeZone: TZ, day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const fmtDay = (ymd) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString('uk-UA', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });
  const hourKey = (iso) => kyivInput(new Date(iso)).slice(0, 13);

  const STATUS = { new: 'Нова', confirmed: 'Підтверджена', done: 'Виконана', cancelled: 'Скасована' };
  const VIA = { call: 'Дзвінок', telegram: 'Telegram', viber: 'Viber' };

  // ---------- Підключення ----------
  let cfg;
  try {
    cfg = await (await fetch('/api/config')).json();
  } catch {
    say('Не вдалося отримати налаштування сайту. Перевірте змінні середовища в Cloudflare.', 'err');
    return;
  }
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'kapelka-admin' },
  });

  let services = [];
  let pollTimer = null;

  function show(id) {
    ['login', 'zayavky', 'rozklad', 'tsiny'].forEach((s) => { $(`#${s}`).hidden = s !== id; });
    const signedIn = id !== 'login';
    $('.admin-tabs').hidden = !signedIn;
    $('#logout').hidden = !signedIn;
    if (signedIn) markTab(id);
  }
  function markTab(id) {
    document.querySelectorAll('.admin-tabs a').forEach((a) => {
      if (a.dataset.tab === id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  async function enter() {
    const { data, error } = await sb.rpc('is_admin');
    if (error || data !== true) {
      await sb.auth.signOut();
      show('login');
      say('Цей обліковий запис не має доступу до адмінки. Зверніться до власника.', 'err');
      return;
    }
    clearMsg();
    const { data: svc } = await sb.from('services').select('*').order('sort');
    services = svc || [];
    route();
    clearInterval(pollTimer);
    pollTimer = setInterval(() => {
      countNew();
      if (!$('#zayavky').hidden && !document.activeElement?.closest('.req')) loadRequests();
    }, 30_000);
  }

  function route() {
    const tab = (location.hash || '#zayavky').slice(1);
    const id = ['zayavky', 'rozklad', 'tsiny'].includes(tab) ? tab : 'zayavky';
    show(id);
    countNew();
    if (id === 'zayavky') loadRequests();
    if (id === 'rozklad') loadSchedule();
    if (id === 'tsiny') loadSettings();
  }
  window.addEventListener('hashchange', async () => {
    const { data } = await sb.auth.getSession();
    if (data.session) { clearMsg(); route(); }
  });

  // ---------- Вхід / вихід ----------
  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const btn = e.target.querySelector('button');
    btn.disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
    btn.disabled = false;
    if (error) { say('Невірний email або пароль.', 'err'); return; }
    f.password.value = '';
    enter();
  });
  $('#logout').addEventListener('click', async () => {
    clearInterval(pollTimer);
    await sb.auth.signOut();
    show('login');
    say('Ви вийшли.');
  });

  // ---------- Заявки ----------
  async function countNew() {
    const { count } = await sb.from('requests').select('id', { count: 'exact', head: true }).eq('status', 'new');
    const b = $('.badge-new');
    b.hidden = !count;
    b.textContent = count || '';
  }

  async function loadRequests() {
    const filter = document.querySelector('input[name="filter"]:checked').value;
    let q = sb.from('requests').select('*');
    if (filter === 'new') q = q.eq('status', 'new').order('created_at', { ascending: false });
    else if (filter === 'confirmed') q = q.eq('status', 'confirmed').order('appointment_at');
    else q = q.order('created_at', { ascending: false }).limit(200);
    const [{ data, error }, { data: confirmed }] = await Promise.all([
      q, sb.from('requests').select('id, appointment_at').eq('status', 'confirmed'),
    ]);
    if (error) { say(`Не вдалося завантажити заявки: ${error.message}`, 'err'); return; }
    const busy = new Map();
    (confirmed || []).forEach((r) => { const k = hourKey(r.appointment_at); busy.set(k, [...(busy.get(k) || []), r.id]); });
    const list = $('#requests');
    list.innerHTML = data.length ? data.map((r) => renderRequest(r, busy)).join('') : '<p class="empty">Заявок немає.</p>';
  }

  function contactLink(r) {
    const tel = esc(r.phone);
    if (r.contact_via === 'telegram') return `<a href="https://t.me/${tel}" target="_blank" rel="noopener">${tel}</a> · Telegram`;
    if (r.contact_via === 'viber') return `<a href="viber://chat?number=${encodeURIComponent(r.phone)}">${tel}</a> · Viber`;
    return `<a href="tel:${tel}">${tel}</a> · дзвінок`;
  }

  function renderRequest(r, busy) {
    const svc = services.find((s) => s.key === r.service_key);
    const desired = r.desired_date ? `${fmtDay(r.desired_date)}${r.desired_time ? `, ${r.desired_time}` : ''}` : 'якнайшвидше';
    const defaultTime = r.appointment_at ? kyivInput(new Date(r.appointment_at))
      : r.desired_date ? `${r.desired_date}T${r.desired_time || '10:00'}`
      : kyivInput(new Date(Math.ceil(Date.now() / 3_600_000) * 3_600_000));
    const others = r.appointment_at ? (busy.get(hourKey(r.appointment_at)) || []).filter((id) => id !== r.id) : [];
    const confirmBlock = (label) => `
      <label>Час прийому (Київ)<input type="datetime-local" name="at" value="${defaultTime}" step="900"></label>
      <button class="btn btn-primary" data-act="confirm">${label}</button>`;
    let actions = '';
    if (r.status === 'new') actions = `${confirmBlock('Підтвердити')}<button class="btn" data-act="cancelled">Скасувати</button>`;
    if (r.status === 'confirmed') actions = `${confirmBlock('Змінити час')}<button class="btn" data-act="done">Виконано</button><button class="btn" data-act="cancelled">Скасувати</button>`;
    if (r.status === 'done' || r.status === 'cancelled') actions = '<button class="btn" data-act="new">Повернути в нові</button>';
    return `
      <article class="req" data-id="${r.id}">
        <div class="req-top">
          <b>№${r.id}</b><span class="status ${r.status}">${STATUS[r.status]}</span>
          <span class="req-meta">надійшла ${fmtDateTime(r.created_at)}</span>
        </div>
        <dl>
          <dt>Ім'я</dt><dd>${esc(r.name) || '—'}</dd>
          <dt>Зв'язок</dt><dd>${contactLink(r)}</dd>
          <dt>Послуга</dt><dd>${esc(svc?.title || 'консультація')}</dd>
          <dt>Бажаний час</dt><dd>${esc(desired)}</dd>
          ${r.appointment_at ? `<dt>Підтверджено</dt><dd>${fmtDateTime(r.appointment_at)}</dd>` : ''}
        </dl>
        ${others.length ? `<p class="warn-text">На цю годину також записано: №${others.join(', №')}</p>` : ''}
        <div class="req-actions">${actions}<button class="btn danger" data-act="delete">Видалити</button></div>
      </article>`;
  }

  $('#requests').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const card = btn.closest('.req');
    const id = Number(card.dataset.id);
    const act = btn.dataset.act;
    let patch;
    if (act === 'delete') {
      if (!confirm(`Видалити заявку №${id} назавжди? Відновити її буде неможливо.`)) return;
      btn.disabled = true;
      const { error } = await sb.from('requests').delete().eq('id', id);
      if (error) { say(`Не вдалося видалити: ${error.message}`, 'err'); btn.disabled = false; return; }
      say(`Заявку №${id} видалено.`);
      loadRequests(); countNew();
      return;
    }
    if (act === 'confirm') {
      const v = card.querySelector('input[name="at"]').value;
      if (!v) { say('Вкажіть дату й час прийому.', 'err'); return; }
      const iso = kyivToISO(v);
      const { data: clash } = await sb.from('requests').select('id, appointment_at').eq('status', 'confirmed').neq('id', id)
        .gte('appointment_at', new Date(new Date(iso).getTime() - 3_599_000).toISOString())
        .lte('appointment_at', new Date(new Date(iso).getTime() + 3_599_000).toISOString());
      if (clash?.length && !confirm(`Протягом години від цього часу вже є запис №${clash.map((c) => c.id).join(', №')}. Все одно підтвердити?`)) return;
      patch = { status: 'confirmed', appointment_at: iso };
    } else if (act === 'new') {
      patch = { status: 'new', appointment_at: null };
    } else {
      patch = { status: act };
    }
    btn.disabled = true;
    const { error } = await sb.from('requests').update(patch).eq('id', id);
    if (error) { say(`Не вдалося зберегти: ${error.message}`, 'err'); btn.disabled = false; return; }
    say(act === 'confirm' ? `Заявку №${id} підтверджено на ${fmtDateTime(patch.appointment_at)}. Повідомте людину.` : `Заявка №${id}: ${STATUS[patch.status].toLowerCase()}.`);
    loadRequests(); countNew();
  });
  document.querySelectorAll('input[name="filter"]').forEach((el) => el.addEventListener('change', loadRequests));
  $('#refresh').addEventListener('click', () => { loadRequests(); countNew(); });

  // ---------- Розклад ----------
  async function loadSchedule() {
    const from = new Date(Date.now() - 3_600_000).toISOString();
    const to = new Date(Date.now() + 14 * 86_400_000).toISOString();
    const { data, error } = await sb.from('requests').select('*').eq('status', 'confirmed')
      .gte('appointment_at', from).lte('appointment_at', to).order('appointment_at');
    if (error) { say(`Не вдалося завантажити розклад: ${error.message}`, 'err'); return; }
    const days = new Map();
    data.forEach((r) => { const d = kyivDate(new Date(r.appointment_at)); days.set(d, [...(days.get(d) || []), r]); });
    $('#schedule').innerHTML = days.size ? [...days].map(([d, rows]) => `
      <div class="day"><h3>${esc(fmtDay(d))}</h3><ul>${rows.map((r) => `
        <li><time>${kyivInput(new Date(r.appointment_at)).slice(11)}</time>
        <span>№${r.id} · ${esc(services.find((s) => s.key === r.service_key)?.title || 'консультація')} · ${esc(r.name || 'без імені')} · ${contactLink(r)}</span></li>`).join('')}
      </ul></div>`).join('') : '<p class="empty">Підтверджених записів на найближчі 14 днів немає.</p>';
  }

  // ---------- Ціни й тексти ----------
  const PHONE_RE = /^\+380\d{9}$/;
  async function loadSettings() {
    const [{ data: svc, error: e1 }, { data: content, error: e2 }] = await Promise.all([
      sb.from('services').select('*').order('sort'), sb.from('content').select('*').order('sort'),
    ]);
    if (e1 || e2) { say(`Не вдалося завантажити: ${(e1 || e2).message}`, 'err'); return; }
    services = svc;
    $('#services').innerHTML = svc.map((s) => `
      <form class="svc" data-key="${esc(s.key)}">
        <label>Назва<input name="title" value="${esc(s.title)}" maxlength="80" required></label>
        <label>Ціна від, грн<input name="price_from" type="number" min="0" step="50" value="${s.price_from ?? ''}" placeholder="не вказано"></label>
        <label class="inline-check"><input type="checkbox" name="active" ${s.active ? 'checked' : ''}>У формі запису</label>
        <button class="btn btn-primary">Зберегти</button>
      </form>`).join('');
    $('#content').innerHTML = content.map((c) => `
      <form class="cnt" data-key="${esc(c.key)}">
        <label>${esc(c.label)}${c.key === 'doctor_bio'
          ? `<textarea name="value" maxlength="1000">${esc(c.value)}</textarea>`
          : `<input name="value" value="${esc(c.value)}" maxlength="1000">`}</label>
        <button class="btn btn-primary">Зберегти</button>
      </form>`).join('');
  }

  $('#tsiny').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const key = form.dataset.key;
    const f = form.elements;
    let res;
    if (form.classList.contains('svc')) {
      const price = f.price_from.value === '' ? null : Number(f.price_from.value);
      if (price !== null && !(Number.isInteger(price) && price >= 0)) { say('Ціна має бути цілим числом гривень.', 'err'); return; }
      res = await sb.from('services').update({ title: f.title.value.trim(), price_from: price, active: f.active.checked }).eq('key', key).select();
    } else {
      const value = f.value.value.trim();
      if (key === 'phone' && !PHONE_RE.test(value)) { say('Телефон вкажіть у форматі +380XXXXXXXXX.', 'err'); return; }
      if (key === 'telegram_url' && !/^https:\/\/t\.me\/[A-Za-z0-9_+\/-]*$/.test(value)) { say('Посилання на Telegram має починатися з https://t.me/', 'err'); return; }
      res = await sb.from('content').update({ value }).eq('key', key).select();
    }
    if (res.error || !res.data?.length) { say(`Не збережено: ${res.error?.message || 'немає прав'}`, 'err'); return; }
    say('Збережено. На сайті з\'явиться протягом хвилини.');
  });

  // ---------- Старт ----------
  sb.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') { clearInterval(pollTimer); show('login'); }
  });
  const { data: { session } } = await sb.auth.getSession();
  if (session) enter(); else show('login');
})();
