// Наскрізна перевірка на локальній копії: Supabase (PostgreSQL + PostgREST + Auth),
// Cloudflare Pages (wrangler pages dev), підробні Telegram і Turnstile (mock-external.mjs).
// Запуск: node dev/e2e.cjs   (усе має бути запущене, див. docs/ROZROBKA.md)
const { chromium, devices } = require('playwright');
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const SITE = 'http://127.0.0.1:8788';
const SB = 'http://127.0.0.1:54321';
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const vars = Object.fromEntries(fs.readFileSync(path.join(__dirname, '..', '.dev.vars'), 'utf8')
  .split('\n').filter(Boolean).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const sql = (q) => execSync(`su postgres -c ${JSON.stringify(`psql -qtA -d kapelka -c ${JSON.stringify(q)}`)}`).toString().trim();

let failed = 0;
function check(ok, label) {
  console.log(`${ok ? '✔' : '✘'} ${label}`);
  if (!ok) failed++;
}
const kyivDate = (offsetDays) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv' })
  .format(new Date(Date.now() + offsetDays * 86_400_000));
const tomorrow = kyivDate(1);

async function prepare(page) {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.route('https://challenges.cloudflare.com/**', (r) => r.fulfill({
    contentType: 'application/javascript',
    body: 'window.turnstile={render:()=>1,getResponse:()=>"pass-token",reset:()=>{}};',
  }));
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts|ERR_FAILED|net::/.test(m.text())) errors.push(m.text()); });
  return errors;
}

async function api(body, headers = { origin: SITE }) {
  const r = await fetch(`${SITE}/api/zayavka`, {
    method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body),
  });
  return { status: r.status, data: await r.json() };
}

(async () => {
  sql('truncate public.requests restart identity');
  sql("update public.services set price_from = null; update public.content set value = '+380000000000' where key = 'phone'");
  const logStart = (await (await fetch('http://127.0.0.1:8790/log')).json()).length;
  const browser = await chromium.launch();

  // ---------- 1. Адмінка: ціни й тексти ----------
  const adminCtx = await browser.newContext({ bypassCSP: true, viewport: { width: 1280, height: 900 } }); // CSP адмінки дозволяє лише *.supabase.co
  const admin = await adminCtx.newPage();
  const adminErrors = await prepare(admin);
  admin.on('dialog', (d) => d.accept());
  await admin.goto(`${SITE}/admin/`);
  await admin.fill('input[name="email"]', 'admin@kapelka.test');
  await admin.fill('input[name="password"]', 'Admin-pass-123');
  await admin.click('#login-form button');
  await admin.waitForSelector('#zayavky:not([hidden])');
  check(true, 'адмін увійшов');
  await admin.click('a[data-tab="tsiny"]');
  await admin.waitForSelector('#services form');
  const prices = { zapiy: '2500', pokhmillya: '900', dodomu: '1500' };
  for (const [k, v] of Object.entries(prices)) {
    const f = admin.locator(`#services form[data-key="${k}"]`);
    await f.locator('input[name="price_from"]').fill(v);
    await f.locator('button').click();
    await admin.waitForFunction(() => document.querySelector('#msg').textContent.startsWith('Збережено'));
    await admin.evaluate(() => { document.querySelector('#msg').textContent = ''; });
  }
  const texts = { phone: '+380671234567', address: 'вул. Тестова, 1', arrival_time: '30–40', doctor_name: 'Тестовий Лікар', license: 'АВ 000000' };
  for (const [k, v] of Object.entries(texts)) {
    const f = admin.locator(`#content form[data-key="${k}"]`);
    await f.locator('[name="value"]').fill(v);
    await f.locator('button').click();
    await admin.waitForFunction(() => document.querySelector('#msg').textContent.startsWith('Збережено'));
    await admin.evaluate(() => { document.querySelector('#msg').textContent = ''; });
  }
  const badPhone = admin.locator('#content form[data-key="phone"]');
  await badPhone.locator('[name="value"]').fill('12345');
  await badPhone.locator('button').click();
  check(/\+380XXXXXXXXX/.test(await admin.textContent('#msg')), 'адмінка не приймає неправильний телефон');
  await badPhone.locator('[name="value"]').fill(texts.phone);
  check(sql("select price_from from services where key='zapiy'") === '2500', 'ціна збережена в базі');
  await admin.screenshot({ path: `${OUT}/admin-prices.png`, fullPage: true });

  // ---------- 2. Сайт показує нові ціни й контакти в HTML ----------
  const html = await (await fetch(`${SITE}/vyvedennya-iz-zapoyu/`)).text();
  check(html.includes('<span data-price="zapiy">2\u00a0500</span>'), 'ціна з адмінки в HTML сторінки послуги');
  check(html.includes('href="tel:+380671234567"') && !html.includes('tel:+380000000000'), 'телефон з адмінки в усіх посиланнях tel:');
  check(html.includes('"telephone": "+380671234567"') && /Ціна від 2\u00a0500 грн/.test(html), 'телефон і ціна в JSON-LD та meta description');
  check(html.includes('вул. Тестова, 1') && html.includes('АВ 000000'), 'адреса й ліцензія з адмінки');
  const home = await (await fetch(`${SITE}/`)).text();
  check(home.includes('data-price="pokhmillya">900<') && home.includes('data-k="doctor_name">Тестовий Лікар<'), 'головна: ціни й лікар');
  const homeRes = await fetch(`${SITE}/`);
  check(/frame-ancestors 'none'/.test(homeRes.headers.get('content-security-policy') || ''), 'заголовки безпеки на сайті');

  // ---------- 3. Заявка з телефона (мобільний Chrome, з CSP сайту) ----------
  const mobileCtx = await browser.newContext({ ...devices['Pixel 7'] });
  const mobile = await mobileCtx.newPage();
  const mobileErrors = await prepare(mobile);
  await mobile.goto(`${SITE}/vyvedennya-iz-zapoyu/`);
  await mobile.click('.hero a[href="#zapys"]');
  await mobile.waitForSelector('.booking-form');
  check(await mobile.inputValue('.booking-form select[name="service"]') === 'zapiy', 'послуга сторінки обрана у формі');
  await mobile.fill('.booking-form input[name="name"]', 'Ігор');
  await mobile.fill('.booking-form input[name="phone"]', '067 765 43 21');
  await mobile.click('.booking-form .chips label:has-text("Telegram")');
  await mobile.click('.booking-form .chips label:has-text("Обрати дату й час")');
  await mobile.fill('.booking-form input[name="date"]', tomorrow);
  await mobile.dispatchEvent('.booking-form input[name="date"]', 'change');
  await mobile.waitForFunction(() => document.querySelector('.booking-form select[name="time"]').options.length === 24);
  await mobile.selectOption('.booking-form select[name="time"]', '14:00');
  await mobile.click('.booking-form button[type="submit"]');
  check(/згод/.test(await mobile.textContent('.booking-msg')), 'без згоди форма не надсилається');
  await mobile.check('.booking-form input[name="consent"]');
  await mobile.screenshot({ path: `${OUT}/mobile-form.png`, fullPage: false });
  await mobile.click('.booking-form button[type="submit"]');
  await mobile.waitForSelector('.booking-done');
  const done = await mobile.textContent('.booking-done');
  check(/Заявку №1 прийнято/.test(done) && /напише в Telegram/.test(done), 'людина бачить «Заявку №1 прийнято»');
  await mobile.locator('.booking-done').scrollIntoViewIfNeeded();
  await mobile.screenshot({ path: `${OUT}/mobile-done.png` });
  const row = sql("select phone||'|'||coalesce(name,'')||'|'||contact_via||'|'||service_key||'|'||desired_date||'|'||desired_time||'|'||status from requests where id=1");
  check(row === `+380677654321|Ігор|telegram|zapiy|${tomorrow}|14:00|new`, `заявка в базі: ${row}`);

  // ---------- 4. Telegram: лише номер заявки, без персональних даних ----------
  await new Promise((r) => setTimeout(r, 500));
  const log = (await (await fetch('http://127.0.0.1:8790/log')).json()).slice(logStart);
  const tg = log.filter((l) => l.url.startsWith('/telegram/bot123:local/sendMessage'));
  check(tg.length === 1 && /Нова заявка №1/.test(tg[0].body) && /\/admin\//.test(tg[0].body), 'повідомлення в Telegram надіслано');
  check(tg.length === 1 && !/677654321|Ігор|запою|zapiy/.test(tg[0].body), 'у Telegram немає телефону, імені й послуги');
  check(log.some((l) => l.url === '/turnstile' && l.body.includes('pass-token')), 'Turnstile перевірено на сервері');

  // ---------- 5. Адмін підтверджує час ----------
  await admin.click('a[data-tab="zayavky"]');
  await admin.waitForSelector('.req[data-id="1"]');
  check((await admin.textContent('.badge-new')) === '1', 'лічильник нових заявок');
  const card = admin.locator('.req[data-id="1"]');
  check(await card.locator('input[name="at"]').inputValue() === `${tomorrow}T14:00`, 'бажаний час підставлено для підтвердження');
  await admin.screenshot({ path: `${OUT}/admin-requests.png`, fullPage: true });
  await card.locator('button[data-act="confirm"]').click();
  await admin.waitForFunction(() => /підтверджено/.test(document.querySelector('#msg').textContent));
  const appt = sql("select status||'|'||to_char(appointment_at at time zone 'Europe/Kyiv','YYYY-MM-DD HH24:MI') from requests where id=1");
  check(appt === `confirmed|${tomorrow} 14:00`, `підтверджено в базі за київським часом: ${appt}`);
  await admin.click('a[data-tab="rozklad"]');
  await admin.waitForSelector('.day');
  check(/14:00/.test(await admin.textContent('#schedule')) && /№1/.test(await admin.textContent('#schedule')), 'запис у розкладі');
  await admin.screenshot({ path: `${OUT}/admin-schedule.png`, fullPage: true });

  // ---------- 6. Зайнята година у формі ----------
  await mobile.goto(`${SITE}/narkoloh-dodomu/#zapys`);
  await mobile.waitForSelector('.booking-form');
  await mobile.click('.booking-form .chips label:has-text("Обрати дату й час")');
  await mobile.fill('.booking-form input[name="date"]', tomorrow);
  await mobile.dispatchEvent('.booking-form input[name="date"]', 'change');
  await mobile.waitForFunction(() => [...document.querySelector('.booking-form select[name="time"]').options].some((o) => o.disabled));
  const busyOpt = await mobile.$eval('.booking-form select[name="time"] option[value="14:00"]', (o) => [o.disabled, o.textContent]);
  check(busyOpt[0] && /зайнято/.test(busyOpt[1]), 'підтверджена година у формі позначена «зайнято»');

  // ---------- 7. Захист API ----------
  const good = { phone: '0501112233', consent: true, token: 'pass-token', contact_via: 'call' };
  check((await api(good, {})).status === 403, 'без заголовка Origin сайту — відмова');
  check((await api({ ...good, token: 'bad' })).status === 400, 'без проходження Turnstile — відмова');
  check((await api({ ...good, phone: '12345' })).data.field === 'phone', 'неправильний телефон — відмова');
  check((await api({ ...good, consent: false })).data.field === 'consent', 'без згоди — відмова');
  check((await api({ ...good, date: '2020-01-01', time: '10:00' })).data.field === 'date', 'дата в минулому — відмова');
  check((await api({ ...good, website: 'http://spam' })).data.id === 0 && sql("select count(*) from requests where phone='+380501112233'") === '0', 'бот у пастці: відповідь «ок», але нічого не збережено');
  const r1 = await api(good); const r2 = await api(good); const r3 = await api(good); const r4 = await api(good);
  check(r1.status === 200 && r2.status === 200 && r3.status === 200 && r4.status === 429, 'не більше 3 заявок з одного номера за годину');
  const anon = await fetch(`${SB}/rest/v1/requests?select=*`, { headers: { apikey: vars.SUPABASE_ANON_KEY } });
  check(anon.status === 401 || anon.status === 403, `публічний ключ не читає заявки (HTTP ${anon.status})`);
  const anonRpc = await fetch(`${SB}/rest/v1/rpc/submit_request`, { method: 'POST', headers: { apikey: vars.SUPABASE_ANON_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ p_name: '', p_phone: '+380501112299', p_contact_via: 'call', p_service_key: null, p_desired_date: null, p_desired_time: null }) });
  check(anonRpc.status === 401 || anonRpc.status === 403, 'публічний ключ не створює заявки в обхід сайту');

  // ---------- 8. Користувач без прав адміністратора ----------
  const tok = await (await fetch(`${SB}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: vars.SUPABASE_ANON_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ email: 'nurse@kapelka.test', password: 'Nurse-pass-123' }) })).json();
  const nurseRows = await (await fetch(`${SB}/rest/v1/requests?select=id`, { headers: { apikey: vars.SUPABASE_ANON_KEY, authorization: `Bearer ${tok.access_token}` } })).json();
  check(Array.isArray(nurseRows) && nurseRows.length === 0, 'увійшов, але не адмін — заявок не бачить');
  const nurseUpd = await fetch(`${SB}/rest/v1/services?key=eq.zapiy`, { method: 'PATCH', headers: { apikey: vars.SUPABASE_ANON_KEY, authorization: `Bearer ${tok.access_token}`, 'content-type': 'application/json', prefer: 'return=representation' }, body: '{"price_from":1}' });
  check((await nurseUpd.json()).length === 0 && sql("select price_from from services where key='zapiy'") === '2500', 'не адмін — ціни змінити не може');
  const nurseCtx = await browser.newContext({ bypassCSP: true });
  const nurse = await nurseCtx.newPage();
  await prepare(nurse);
  await nurse.goto(`${SITE}/admin/`);
  await nurse.fill('input[name="email"]', 'nurse@kapelka.test');
  await nurse.fill('input[name="password"]', 'Nurse-pass-123');
  await nurse.click('#login-form button');
  await nurse.waitForFunction(() => /не має доступу/.test(document.querySelector('#msg').textContent));
  check(await nurse.isHidden('#zayavky'), 'адмінка не відкривається для не-адміна');

  // ---------- 9. Видалення й автоочищення ----------
  sql("insert into requests (phone, created_at) values ('+380509999999', now() - interval '91 days')");
  check((await api({ ...good, phone: '0631234567' })).status === 200 && sql("select count(*) from requests where phone='+380509999999'") === '0', 'заявки старші за 90 днів видаляються');
  await admin.click('a[data-tab="zayavky"]');
  await admin.click('input[name="filter"][value="all"] + span');
  await admin.waitForSelector('.req[data-id="1"]');
  await admin.locator('.req[data-id="1"] button[data-act="delete"]').click();
  await admin.waitForFunction(() => /видалено/.test(document.querySelector('#msg').textContent));
  check(sql('select count(*) from requests where id=1') === '0', 'адмін видаляє заявку на прохання людини');

  check(mobileErrors.length === 0, `помилок JavaScript на сайті немає ${mobileErrors.join(' | ')}`);
  check(adminErrors.length === 0, `помилок JavaScript в адмінці немає ${adminErrors.join(' | ')}`);
  await browser.close();
  console.log(failed ? `\nНЕ ПРОЙДЕНО: ${failed}` : '\nУсі перевірки пройдено.');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
