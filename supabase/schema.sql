-- KAPELKA: заявки й запис на час, послуги з цінами, тексти сайту, адміністратори.
-- Виконати один раз у Supabase → SQL Editor. Повторний запуск безпечний: дані не стираються.
--
-- Хто що може:
--   відвідувач сайту (anon)  — лише читати послуги й тексти. Заявки напряму не пише й не бачить;
--   функція сайту (service_role, ключ лише в Cloudflare) — створює заявку через submit_request();
--   адміністратор (увійшов у /admin/ і є в таблиці admins) — бачить і змінює заявки, ціни, тексти.

-- ---------- Адміністратори ----------
create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;

-- ---------- Послуги та ціни ----------
create table if not exists public.services (
  key        text primary key check (key ~ '^[a-z_]{2,30}$'),
  title      text not null check (char_length(title) between 2 and 80),
  price_from integer check (price_from between 0 and 1000000),   -- «від … грн»; порожньо = ціну ще не вказано
  active     boolean not null default true,                       -- чи показувати у формі запису
  sort       smallint not null default 0
);

-- ---------- Тексти сайту ----------
create table if not exists public.content (
  key   text primary key,
  label text not null,               -- підпис поля в адмінці
  value text not null default '' check (char_length(value) <= 1000),
  sort  smallint not null default 0
);

-- ---------- Заявки й запис на час ----------
-- Мінімум даних: без діагнозів, скарг і коментарів. Через 90 днів заявка видаляється.
create table if not exists public.requests (
  id             bigint generated always as identity primary key,
  created_at     timestamptz not null default now(),
  name           text check (char_length(name) <= 40),                         -- ім'я або псевдонім, необов'язково
  phone          text not null check (phone ~ '^\+380[0-9]{9}$'),
  contact_via    text not null default 'call' check (contact_via in ('call', 'telegram', 'viber')),
  service_key    text references public.services (key) on update cascade on delete set null,
  desired_date   date,
  desired_time   text check (desired_time is null or desired_time ~ '^([01][0-9]|2[0-3]):00$'),  -- порожньо = якнайшвидше
  status         text not null default 'new' check (status in ('new', 'confirmed', 'done', 'cancelled')),
  appointment_at timestamptz,                                                  -- час, який підтвердив адміністратор
  consent_at     timestamptz not null default now(),                           -- коли людина дала згоду
  updated_at     timestamptz not null default now(),
  constraint confirmed_has_time check (status <> 'confirmed' or appointment_at is not null)
);
create index if not exists requests_created_idx on public.requests (created_at desc);
create index if not exists requests_phone_idx on public.requests (phone, created_at desc);
create index if not exists requests_appointment_idx on public.requests (appointment_at) where status = 'confirmed';

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists requests_touch on public.requests;
create trigger requests_touch before update on public.requests
  for each row execute function public.touch_updated_at();

-- ---------- Права ----------
alter table public.admins   enable row level security;
alter table public.services enable row level security;
alter table public.content  enable row level security;
alter table public.requests enable row level security;

revoke all on public.admins, public.services, public.content, public.requests from anon, authenticated;
grant select on public.services, public.content to anon, authenticated;
grant insert, update, delete on public.services to authenticated;
grant update (value) on public.content to authenticated;
grant select, delete on public.requests to authenticated;
grant update (status, appointment_at) on public.requests to authenticated;
grant select on public.admins to authenticated;
grant all on public.admins, public.services, public.content, public.requests to service_role;

drop policy if exists "admins: свій рядок" on public.admins;
create policy "admins: свій рядок" on public.admins for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "services: читають усі" on public.services;
create policy "services: читають усі" on public.services for select to anon, authenticated using (true);
drop policy if exists "services: змінює адмін" on public.services;
create policy "services: змінює адмін" on public.services for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "content: читають усі" on public.content;
create policy "content: читають усі" on public.content for select to anon, authenticated using (true);
drop policy if exists "content: змінює адмін" on public.content;
create policy "content: змінює адмін" on public.content for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "requests: бачить адмін" on public.requests;
create policy "requests: бачить адмін" on public.requests for select to authenticated
  using ((select public.is_admin()));
drop policy if exists "requests: змінює адмін" on public.requests;
create policy "requests: змінює адмін" on public.requests for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "requests: видаляє адмін" on public.requests;
create policy "requests: видаляє адмін" on public.requests for delete to authenticated
  using ((select public.is_admin()));

-- ---------- Видалення старих заявок (90 днів) ----------
create or replace function public.purge_old_requests() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.requests where created_at < now() - interval '90 days';
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------- Нова заявка (викликає лише функція сайту) ----------
create or replace function public.submit_request(
  p_name text, p_phone text, p_contact_via text, p_service_key text,
  p_desired_date date, p_desired_time text
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/Kyiv')::date;
  new_id bigint;
begin
  if p_desired_date is not null and (p_desired_date < today or p_desired_date > today + 30) then
    raise exception 'bad_date' using errcode = 'P0001';
  end if;
  if p_desired_time is not null and p_desired_date is null then
    raise exception 'bad_date' using errcode = 'P0001';
  end if;
  if p_desired_date = today and p_desired_time is not null
     and split_part(p_desired_time, ':', 1)::int < extract(hour from now() at time zone 'Europe/Kyiv') then
    raise exception 'bad_time' using errcode = 'P0001';
  end if;
  if p_service_key is not null
     and not exists (select 1 from public.services where key = p_service_key and active) then
    raise exception 'bad_service' using errcode = 'P0001';
  end if;
  -- Захист від спаму: не більше 3 заявок з одного номера за годину і 40 заявок на весь сайт за 10 хвилин.
  if (select count(*) from public.requests
      where phone = p_phone and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'too_many' using errcode = 'P0001';
  end if;
  if (select count(*) from public.requests where created_at > now() - interval '10 minutes') >= 40 then
    raise exception 'busy' using errcode = 'P0001';
  end if;

  insert into public.requests (name, phone, contact_via, service_key, desired_date, desired_time)
  values (nullif(btrim(p_name), ''), p_phone, coalesce(p_contact_via, 'call'), p_service_key,
          p_desired_date, p_desired_time)
  returning id into new_id;

  perform public.purge_old_requests();
  return new_id;
end $$;

-- ---------- Зайняті години на дату (для форми запису; без жодних даних людей) ----------
create or replace function public.busy_hours(p_date date) returns setof text
language sql stable security definer set search_path = '' as $$
  select distinct to_char(appointment_at at time zone 'Europe/Kyiv', 'HH24:00')
  from public.requests
  where status = 'confirmed'
    and (appointment_at at time zone 'Europe/Kyiv')::date = p_date
  order by 1;
$$;

revoke execute on function public.submit_request(text, text, text, text, date, text) from public, anon, authenticated;
revoke execute on function public.busy_hours(date) from public, anon, authenticated;
revoke execute on function public.purge_old_requests() from public, anon, authenticated;
grant execute on function public.submit_request(text, text, text, text, date, text) to service_role;
grant execute on function public.busy_hours(date) to service_role;
grant execute on function public.purge_old_requests() to service_role;
grant execute on function public.is_admin() to authenticated;

-- ---------- Початкові дані (наявні значення не перезаписуються) ----------
insert into public.services (key, title, price_from, sort) values
  ('zapiy',      'Виведення із запою',       null, 1),
  ('pokhmillya', 'Крапельниця від похмілля', null, 2),
  ('dodomu',     'Виїзд лікаря додому',      null, 3),
  ('statsionar', 'Домашній стаціонар',       null, 4)
on conflict (key) do nothing;

insert into public.content (key, label, value, sort) values
  ('phone',        'Телефон у форматі +380XXXXXXXXX',            '+380000000000', 1),
  ('telegram_url', 'Посилання на Telegram (https://t.me/...)',   'https://t.me/', 2),
  ('address',      'Адреса (без «м. Черкаси»)',                  '[адреса]', 3),
  ('license',      'Номер ліцензії МОЗ',                         '[вкажіть номер]', 4),
  ('arrival_time', 'Час приїзду лікаря, хвилин (напр. 30–40)',    '[час]', 5),
  ('doctor_name',  'Лікар: ім''я та прізвище',                   '[Ім''я та прізвище лікаря]', 6),
  ('doctor_role',  'Лікар: спеціальність і стаж',                '[Спеціальність] · стаж [N] років', 7),
  ('doctor_bio',   'Лікар: кілька речень про себе',              '[Кілька речень про лікаря: освіта, досвід, підхід до пацієнтів і рідних.]', 8)
on conflict (key) do nothing;

-- ---------- Щоденне видалення старих заявок (якщо доступне розширення pg_cron) ----------
-- Без pg_cron старі заявки все одно видаляються під час кожної нової заявки.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('kapelka-purge', '17 3 * * *', 'select public.purge_old_requests()');
exception when others then
  raise notice 'pg_cron недоступний (%): старі заявки видалятимуться під час нових заявок', sqlerrm;
end $$;
