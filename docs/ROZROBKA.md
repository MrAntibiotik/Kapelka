# Локальна перевірка (для розробника)

Наскрізний тест `dev/e2e.cjs` проходить весь шлях на локальній копії: адмін змінює ціни → вони з'являються в HTML → людина з телефона надсилає заявку → сповіщення в Telegram без персональних даних → адмін підтверджує час → година зайнята у формі. Також він перевіряє захист: Turnstile, згоду, ліміт заявок, права доступу, видалення через 90 днів.

Що потрібно запустити:

| Що | Порт | Як |
|---|---|---|
| PostgreSQL 16 | 5432 | база `kapelka`; спершу `dev/supabase-roles.sql`, потім `supabase/schema.sql` |
| Supabase Auth (`github.com/supabase/auth`) | 9999 | `go build`, змінні `GOTRUE_*` з секретом `local-dev-secret-local-dev-secret-0123456789` |
| PostgREST 12 | 3000 | `db-anon-role = "anon"`, той самий `jwt-secret` |
| `node dev/gateway.mjs` | 54321 | імітує адресу Supabase (`/rest/v1`, `/auth/v1`) |
| `node dev/mock-external.mjs` | 8790 | підробні Telegram і Turnstile |
| `npx --prefix dev wrangler pages dev site --port 8788` | 8788 | сайт і функції; змінні — у `.dev.vars` |

Ключі для `.dev.vars`: `node dev/jwt.mjs anon <секрет>` і `node dev/jwt.mjs service_role <секрет>`. Інші змінні:
`TELEGRAM_API=http://127.0.0.1:8790/telegram`, `TURNSTILE_VERIFY_URL=http://127.0.0.1:8790/turnstile`,
`TURNSTILE_SECRET_KEY`/`TURNSTILE_SITE_KEY` — будь-які, `CONTENT_CACHE_SECONDS=0`.

Користувачі для тесту: `admin@kapelka.test` / `Admin-pass-123` (є в `public.admins`) і `nurse@kapelka.test` / `Nurse-pass-123` (не адмін). Створюються через `POST /auth/v1/admin/users` із ключем service_role.

```bash
cd dev && npm install && cd .. && node dev/e2e.cjs
```

Знімки екрана зберігаються в `dev/out/` (у git не потрапляють).

## Внутрішні сторінки

Сторінки послуг, стаціонару й обробки даних збирає `scripts/build_pages.py` з однакових шапки, підвалу й нижньої панелі. Тексти сторінок — у цьому ж файлі. Головна (`site/index.html`) пишеться вручну; шапку й підвал там тримати такими ж.

```bash
python3 scripts/build_pages.py
bash scripts/bump-version.sh
```

Адмінка має власні стилі (`site/admin/base.css`), тож зміни дизайну сайту її не зачіпають.
