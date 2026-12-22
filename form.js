// Форма заявки й запису на час. Малюється в кожному блоці [data-booking].
(() => {
  const roots = document.querySelectorAll('[data-booking]');
  if (!roots.length) return;
  const pageService = document.body.dataset.service || '';
  const HOURS = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const addDays = (iso, n) => {
    const d = new Date(`${iso}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const kyivHour = () => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Kyiv', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  const privacyHref = new URL('pryvatnist/', document.querySelector('a.logo')?.href || location.origin + '/').href;

  let configPromise;
  const getConfig = () => (configPromise ||= fetch('/api/config').then((r) => {
    if (!r.ok) throw new Error('config');
    return r.json();
  }));

  let turnstilePromise;
  const loadTurnstile = () => (turnstilePromise ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => resolve(window.turnstile);
    s.onerror = reject;
    document.head.appendChild(s);
  }));

  roots.forEach(async (root) => {
    let cfg;
    try {
      cfg = await getConfig();
    } catch {
      root.innerHTML = '<p class="booking-msg booking-err">Форма тимчасово недоступна. Будь ласка, зателефонуйте нам.</p>';
      return;
    }
    const uid = Math.random().toString(36).slice(2, 8);
    const options = cfg.services.map((s) => `<option value="${esc(s.key)}"${s.key === pageService ? ' selected' : ''}>${esc(s.title)}</option>`).join('');

    root.innerHTML = `
      <form class="booking-form" novalidate>
        <div class="field">
          <label for="svc-${uid}">Послуга</label>
          <select id="svc-${uid}" name="service">
            <option value="">Ще не знаю, потрібна консультація</option>${options}
          </select>
        </div>
        <div class="field-row">
          <div class="field">
            <label for="name-${uid}">Ім'я або псевдонім <small>(необов'язково)</small></label>
            <input id="name-${uid}" name="name" maxlength="40" autocomplete="given-name">
          </div>
          <div class="field">
            <label for="phone-${uid}">Телефон</label>
            <input id="phone-${uid}" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="050 123 45 67" required>
          </div>
        </div>
        <fieldset class="field">
          <legend>Як з вами зв'язатися</legend>
          <div class="chips">
            <label><input type="radio" name="contact_via" value="call" checked><span>Дзвінок</span></label>
            <label><input type="radio" name="contact_via" value="telegram"><span>Telegram</span></label>
            <label><input type="radio" name="contact_via" value="viber"><span>Viber</span></label>
          </div>
        </fieldset>
        <fieldset class="field">
          <legend>Коли</legend>
          <div class="chips">
            <label><input type="radio" name="when" value="asap" checked><span>Якнайшвидше</span></label>
            <label><input type="radio" name="when" value="pick"><span>Обрати дату й час</span></label>
          </div>
          <div class="field-row when-pick" hidden>
            <div class="field">
              <label for="date-${uid}">Дата</label>
              <input id="date-${uid}" name="date" type="date" min="${cfg.today}" max="${addDays(cfg.today, 30)}" value="${cfg.today}">
            </div>
            <div class="field">
              <label for="time-${uid}">Бажаний час</label>
              <select id="time-${uid}" name="time"></select>
            </div>
          </div>
          <p class="field-hint when-pick" hidden>Час остаточно підтвердить адміністратор.</p>
        </fieldset>
        <div class="hp" aria-hidden="true"><label>Сайт <input name="website" tabindex="-1" autocomplete="off"></label></div>
        <label class="consent">
          <input type="checkbox" name="consent" required>
          <span>Погоджуюся на обробку номера телефону та імені, щоб зі мною зв'язалися щодо запису. <a href="${esc(privacyHref)}" target="_blank">Як ми зберігаємо дані</a>. Заявки видаляються через 90 днів.</span>
        </label>
        <div class="turnstile"></div>
        <button class="btn btn-primary" type="submit">Надіслати заявку</button>
        <p class="booking-msg" role="status" aria-live="polite"></p>
        <p class="field-hint">Це не екстрена допомога. Якщо є загроза життю, телефонуйте 103.</p>
      </form>`;

    const form = root.querySelector('form');
    const msg = form.querySelector('.booking-msg');
    const dateEl = form.elements.date;
    const timeEl = form.elements.time;
    const btn = form.querySelector('button[type="submit"]');

    async function fillHours() {
      const date = dateEl.value;
      let busy = [];
      try {
        busy = (await (await fetch(`/api/slots?date=${encodeURIComponent(date)}`)).json()).busy || [];
      } catch { /* без даних про зайнятість показуємо всі години */ }
      const nowH = date === cfg.today ? kyivHour() : -1;
      const prev = timeEl.value;
      timeEl.innerHTML = HOURS.map((h) => {
        const past = Number(h.slice(0, 2)) < nowH;
        const isBusy = busy.includes(h);
        const label = isBusy ? `${h} (зайнято)` : h;
        return past ? '' : `<option value="${h}"${isBusy ? ' disabled' : ''}>${label}</option>`;
      }).join('');
      if (prev && [...timeEl.options].some((o) => o.value === prev && !o.disabled)) timeEl.value = prev;
      else {
        const first = [...timeEl.options].find((o) => !o.disabled);
        if (first) timeEl.value = first.value;
      }
    }

    form.addEventListener('change', (e) => {
      if (e.target.name === 'when') {
        const pick = form.elements.when.value === 'pick';
        form.querySelectorAll('.when-pick').forEach((el) => { el.hidden = !pick; });
        if (pick) fillHours();
      }
      if (e.target === dateEl) fillHours();
    });

    let widgetId = null;
    if (cfg.turnstileSiteKey) {
      loadTurnstile().then((t) => {
        widgetId = t.render(form.querySelector('.turnstile'), { sitekey: cfg.turnstileSiteKey, language: 'uk', theme: 'light' });
      }).catch(() => {
        msg.textContent = 'Не завантажився захист від спаму. Оновіть сторінку або зателефонуйте нам.';
      });
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.className = 'booking-msg';
      form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
      const f = form.elements;
      const pick = f.when.value === 'pick';
      const payload = {
        service: f.service.value || null,
        name: f.name.value.trim(),
        phone: f.phone.value.trim(),
        contact_via: f.contact_via.value,
        date: pick ? f.date.value : null,
        time: pick ? f.time.value : null,
        consent: f.consent.checked,
        website: f.website.value,
        token: widgetId !== null ? window.turnstile.getResponse(widgetId) : null,
      };
      if (!payload.phone) return fail('Вкажіть номер телефону.', 'phone');
      if (!payload.consent) return fail('Позначте згоду на обробку даних.', 'consent');
      if (pick && !payload.time) return fail('Оберіть вільний час.', 'time');

      btn.disabled = true;
      btn.textContent = 'Надсилаємо…';
      try {
        const res = await fetch('/api/zayavka', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          fail(data.error || 'Не вдалося надіслати заявку. Будь ласка, зателефонуйте нам.', data.field);
          return;
        }
        const how = { call: 'зателефонує', telegram: 'напише в Telegram', viber: 'напише у Viber' }[payload.contact_via];
        root.innerHTML = `<div class="booking-done"><b>Заявку №${Number(data.id) || ''} прийнято.</b>
          <p>Адміністратор ${how}, щоб підтвердити час. Якщо стан погіршується, не чекайте: телефонуйте 103.</p></div>`;
      } catch {
        fail('Немає зв\'язку з сервером. Перевірте інтернет або зателефонуйте нам.');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Надіслати заявку';
        if (widgetId !== null && document.body.contains(form)) window.turnstile.reset(widgetId);
      }
    });

    function fail(text, field) {
      msg.textContent = text;
      msg.className = 'booking-msg booking-err';
      const el = field && form.elements[field];
      if (el) { el.setAttribute('aria-invalid', 'true'); el.focus(); }
    }
  });
})();
