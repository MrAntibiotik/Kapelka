#!/usr/bin/env python3
"""Збирає внутрішні сторінки сайту KAPELKA з однакових шапки, підвалу й нижньої панелі.

Запуск із кореня репозиторію:  python3 scripts/build_pages.py
Головна (site/index.html) пишеться вручну; шапку й підвал тут тримати такими ж, як на ній.
Ціни ([ціна]), телефон, адреса, ліцензія й ім'я лікаря підставляються з бази на льоту
(functions/_middleware.js), тому в файлах лишаються заглушки.
"""
import json
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "site"
TEL = "tel:+380000000000"
TG = "https://t.me/"
VIBER = "viber://chat?number=%2B380000000000"
DROP = ('<svg class="drop" viewBox="0 0 100 150" aria-hidden="true"><path d="M50 3C51 30 63 50 75 68C88 88 90 106 83 119'
        'C76 132 64 138 50 138C36 138 24 132 17 119C10 106 12 88 25 68C37 50 49 30 50 3Z"/>'
        '<path class="drop-hl" d="M32 80C26 92 26 106 31 114"/></svg>')
PHONE_ICON = ('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 '
              '11.4 11.4 0 0 0 3.6.6 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 '
              '1.25.2 2.45.6 3.6a1 1 0 0 1-.25 1l-2.25 2.2Z"/></svg>')
SERVICES = [
    ("vyvedennya-iz-zapoyu", "Виведення із запою"),
    ("statsionar", "Домашній стаціонар"),
    ("narkoloh-dodomu", "Виїзд лікаря додому"),
    ("krapelnytsya-vid-pokhmillya", "Крапельниця від похмілля"),
]


def head(title, desc, ld):
    ld_json = json.dumps(ld, ensure_ascii=False, indent=2)
    return f"""<!doctype html>
<html lang="uk">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>{title}</title>
  <meta name="description" content="{desc}">
  <!-- Тестова версія: прибрати noindex перед запуском -->
  <meta name="robots" content="noindex, nofollow">
  <link rel="icon" href="../favicon.svg" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="../style.css?v=dev">
  <meta name="theme-color" content="#fbf6ef">
  <script type="application/ld+json">
{ld_json}
  </script>
</head>"""


def header(current):
    links = [("../#poslugy", "Послуги", None), ("../statsionar/", "Стаціонар", "statsionar"),
             ("../#yak", "Як це відбувається", None), ("../#likar", "Лікар", None),
             ("#zapys", "Запис", None), ("#kontakty", "Контакти", None)]
    nav = "\n".join(
        f'        <a href="{h}"{" aria-current=\"page\"" if key and key == current else ""}>{t}</a>' for h, t, key in links)
    return f"""  <div class="test-banner">Тестова версія. Телефон, адреса, ціни та фото поки що умовні.</div>

  <header class="bar">
    <div class="wrap bar-in">
      <a class="brand" href="../" aria-label="KAPELKA — на головну">
        {DROP}
        <span>KAPELKA</span>
      </a>
      <nav class="nav" id="nav" aria-label="Розділи">
{nav}
      </nav>
      <div class="bar-act">
        <button class="pill ghost menu-btn" type="button" aria-controls="nav" aria-expanded="false">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h16M4 16h16"/></svg>Меню
        </button>
        <a class="pill solid" href="{TEL}">{PHONE_ICON}<span class="hide-s">Подзвонити</span></a>
      </div>
    </div>
  </header>"""


def footer():
    svc = "<br>\n          ".join(f'<a href="../{slug}/">{name}</a>' for slug, name in SERVICES)
    return f"""  <footer id="kontakty">
    <div class="wrap foot">
      <div>
        <a class="brand" href="../">{DROP}<span>KAPELKA</span></a>
        <p>Анонімна допомога при залежностях у Черкасах.<br>Ліцензія МОЗ України № <span data-k="license">[вкажіть номер]</span>.</p>
      </div>
      <div>
        <h3>Контакти</h3>
        <p>м. Черкаси, <span data-k="address">[адреса]</span><br>
          <a href="{TEL}"><span data-k="phone_display">+380 00 000 00 00</span></a> · цілодобово<br>
          <a href="https://www.instagram.com/kapelka.che/">Instagram @kapelka.che</a></p>
      </div>
      <div>
        <h3>Послуги</h3>
        <p>{svc}</p>
      </div>
    </div>
    <div class="wrap small"><a href="../pryvatnist/">Обробка даних</a> · Інформація на сайті не замінює консультацію лікаря. Є протипоказання.</div>
  </footer>

  <nav class="dock" aria-label="Швидкий зв'язок">
    <a class="pill solid" href="{TEL}">Подзвонити</a>
    <a class="pill line" href="{TG}" rel="nofollow">Telegram</a>
    <a class="pill line" href="{VIBER}">Viber</a>
  </nav>

  <script src="../script.js?v=dev" defer></script>"""


def sub_hero(crumb, chip, h1, em, lead, price_html=None, note=None):
    price = f'\n          <p class="price-pill">{price_html}</p>' if price_html else ""
    note_html = f'\n          <p class="hero-note"><span class="dot"></span>{note}</p>' if note else ""
    cta = "" if not price_html else f"""
          <div class="cta">
            <a class="pill solid big" href="{TEL}">Подзвонити зараз</a>
            <a class="pill line big" href="{TG}" rel="nofollow"><span class="hide-s">Написати в</span>Telegram</a>
            <a class="pill line big" href="{VIBER}">Viber</a>
            <a class="pill line big" href="#zapys">Записатися</a>
          </div>"""
    return f"""    <section class="hero page-hero">
      <div class="wrap">
        <div class="sub-in">
          <nav class="crumbs" aria-label="Ви тут"><a href="../">Головна</a><span aria-hidden="true">/</span>{crumb}</nav>
          <span class="chip"><i></i>{chip}</span>
          <h1>{h1} <em>{em}</em></h1>
          <p class="lead">{lead}</p>{price}{cta}{note_html}
        </div>
      </div>
    </section>"""


def when(items, title="Коли звертатися"):
    tags = "\n".join(f"          <li>{i}</li>" for i in items)
    return f"""    <section>
      <div class="wrap">
        <div class="head"><span class="eyebrow">Ситуація</span><h2>{title}</h2></div>
        <ul class="tags">
{tags}
        </ul>
        <div class="alert">
          <b>Одразу викликайте швидку — 103,</b> якщо є судоми, втрата свідомості, галюцинації, біль у грудях, задишка або блювання з кров'ю.
        </div>
      </div>
    </section>"""


def steps(items, title="Як це відбувається"):
    lis = "\n".join(f"          <li class=\"glass\"><b>{b}</b><span>{s}</span></li>" for b, s in items)
    return f"""    <section class="soft">
      <div class="wrap">
        <div class="head"><span class="eyebrow">Крок за кроком</span><h2>{title}</h2></div>
        <ol class="steps">
{lis}
        </ol>
      </div>
    </section>"""


def promise():
    return """    <section>
      <div class="wrap">
        <div class="head"><span class="eyebrow">Чому KAPELKA</span><h2>Спокійно й чесно</h2></div>
        <div class="grid4">
          <article class="glass p-item"><span class="ico">🔒</span><h3>Анонімно</h3><p>Без обліку й довідок. Достатньо імені, яке ви оберете самі.</p></article>
          <article class="glass p-item"><span class="ico">🏠</span><h3>Як удома</h3><p>Окрема кімната, кухня, тиша замість лікарняних коридорів.</p></article>
          <article class="glass p-item"><span class="ico">🩺</span><h3>Один лікар</h3><p>Веде вас від першого дзвінка до кінця й лишається на зв'язку.</p></article>
          <article class="glass p-item"><span class="ico">₴</span><h3>Ціна наперед</h3><p>Називаємо до початку лікування. Без прихованих доплат.</p></article>
        </div>
      </div>
    </section>"""


def faq(items):
    ds = "\n".join(f'        <details class="glass"><summary>{q}</summary><p>{a}</p></details>' for q, a in items)
    return f"""    <section class="soft">
      <div class="wrap faq">
        <div class="head"><span class="eyebrow">Питання</span><h2>Часто запитують</h2></div>
{ds}
      </div>
    </section>"""


def booking():
    return """    <section class="booking-section" id="zapys">
      <div class="wrap book">
        <div class="head">
          <span class="eyebrow">Запис</span>
          <h2>Важко говорити? Напишіть тут</h2>
          <p class="sub">Залиште номер і зручний час, адміністратор зв'яжеться з вами так, як ви оберете.</p>
        </div>
        <div class="booking" data-booking>
          <noscript><p>Щоб записатися, зателефонуйте нам.</p></noscript>
        </div>
      </div>
    </section>"""


def others(current):
    cards = []
    for slug, name in SERVICES:
        if slug == current:
            continue
        cards.append(f'          <a class="svc glass mini" href="../{slug}/"><h3>{name}</h3><span class="more">Детальніше →</span></a>')
    return """    <section>
      <div class="wrap">
        <div class="head"><span class="eyebrow">Інші послуги</span><h2>Може знадобитися</h2></div>
        <div class="svc-grid three">
""" + "\n".join(cards) + """
        </div>
      </div>
    </section>"""


def ld_service(name, desc, faqs, price_key=True):
    clinic = {"@type": "MedicalClinic", "name": "KAPELKA", "telephone": "+380000000000",
              "address": {"@type": "PostalAddress", "addressLocality": "Черкаси", "addressCountry": "UA"}}
    return [
        {"@context": "https://schema.org", "@type": "MedicalProcedure", "name": name, "description": desc, "provider": clinic},
        {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": strip_tags(a)}} for q, a in faqs]},
        {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Головна", "item": "../"},
            {"@type": "ListItem", "position": 2, "name": name}]},
    ]


def strip_tags(s):
    import re
    return re.sub(r"<[^>]+>", "", s)


def page(slug, service_key, title, desc, ld, body):
    data = f' data-service="{service_key}"' if service_key else ""
    html = f"""{head(title, desc, ld)}
<body{data}>
{header(slug)}

  <main>
{body}
  </main>

{footer()}
{'  <script src="../form.js?v=dev" defer></script>' if service_key else ''}
</body>
</html>
"""
    out = SITE / slug / "index.html"
    out.parent.mkdir(exist_ok=True)
    out.write_text(html.replace("\n\n</body>", "\n</body>"), encoding="utf-8")
    print("✔", out.relative_to(SITE.parent))


# ---------------- Сторінки ----------------

def zapiy():
    faqs = [
        ("Скільки коштує виведення із запою?", 'Від <span data-price="zapiy">[ціна]</span> грн. Остаточна ціна залежить від тривалості запою та стану, лікар назве її до початку процедури, і вона не зміниться.'),
        ("Чи можна вивести із запою вдома?", "Так, якщо немає ознак, які потребують швидкої (судоми, галюцинації, біль у грудях). Лікар оцінить це під час огляду. Якщо вдома неспокійно, можна кілька днів побути в домашньому стаціонарі."),
        ("Скільки триває крапельниця?", "Зазвичай 1–2 години. Іноді потрібно 2–3 процедури поспіль."),
        ("Що буде після крапельниці?", "Лікар дасть рекомендації щодо сну й харчування, а за бажанням — консультацію психолога й план відновлення, щоб запій не повторився."),
    ]
    desc = "Виведення із запою в Черкасах: крапельниця вдома або в домашньому стаціонарі, огляд лікаря, анонімно та цілодобово. Ціна від [ціна] грн."
    body = "\n\n".join([
        sub_hero("Виведення із запою", "Анонімно · цілодобово · Черкаси", "Виведення із запою", "без осуду",
                 "Крапельниця вдома або в домашньому стаціонарі. Лікар стабілізує стан, знімає інтоксикацію й допоможе скласти план, щоб запій не повторився.",
                 'від <b><span data-price="zapiy">[ціна]</span> грн</b><small>точну ціну лікар назве до початку</small>'),
        when(["запій триває 2 дні й довше", "тремор, пітливість, безсоння", "нудота й блювання, неможливо їсти",
              "стрибки тиску, прискорене серцебиття", "тривога, дратівливість"]),
        steps([("Дзвінок або повідомлення", "Розповідаєте, скільки триває запій і як людина почувається. Можна не називати імені."),
               ("Огляд і ціна", "Тиск, пульс, сатурація, хронічні хвороби, протипоказання. Лікар називає ціну до початку."),
               ("Крапельниця", "Розчини для водно-сольового балансу, підтримка серця, печінки й нервової системи. Склад підбирає лікар."),
               ("Відновлення", "Сон, харчування, за бажанням психолог і план на наступні тижні. Лікар лишається на зв'язку.")]),
        promise(), faq(faqs), booking(), others("vyvedennya-iz-zapoyu")])
    page("vyvedennya-iz-zapoyu", "zapiy", "Виведення із запою в Черкасах — крапельниця вдома, анонімно 24/7 | KAPELKA",
         desc, ld_service("Виведення із запою", desc, faqs), body)


def pokhmillya():
    faqs = [
        ("Як швидко подіє крапельниця?", "Більшість людей відчувають полегшення вже під час процедури або протягом години після неї."),
        ("Чи можна приїхати до вас?", "Так, або лікар приїде до вас. Адресу надішлемо після запису."),
        ("Які протипоказання?", "Деякі хвороби серця й нирок, алергія на компоненти. Тому перед процедурою лікар обов'язково оглядає."),
        ("Скільки коштує?", 'Від <span data-price="pokhmillya">[ціна]</span> грн. Точну ціну лікар назве до початку процедури.'),
    ]
    desc = "Крапельниця від похмілля в Черкасах: відновлення водно-сольового балансу та самопочуття за 1–2 години. Вдома або в нас. Ціна від [ціна] грн."
    body = "\n\n".join([
        sub_hero("Крапельниця від похмілля", "Анонімно · цілодобово · Черкаси", "Крапельниця від похмілля", "за 1–2 години",
                 "Головний біль, нудота, слабкість? Крапельниця відновлює водно-сольовий баланс і самопочуття. Вдома або в спокійній кімнаті в нас.",
                 'від <b><span data-price="pokhmillya">[ціна]</span> грн</b><small>точну ціну лікар назве до початку</small>'),
        when(["сильний головний біль і слабкість", "нудота, блювання, зневоднення", "потрібно швидко повернутися до справ",
              "сухість у роті, серцебиття, тремор"]),
        steps([("Заявка", "Телефон, Telegram або Viber, можна анонімно."),
               ("Короткий огляд", "Тиск, пульс, протипоказання. Ціна — до початку."),
               ("Крапельниця", "Регідратація, вітаміни, підтримка печінки. Зазвичай 40–90 хвилин."),
               ("Готово", "Порада, як швидше відновитися. Лікар на зв'язку, якщо щось турбує.")]),
        promise(), faq(faqs), booking(), others("krapelnytsya-vid-pokhmillya")])
    page("krapelnytsya-vid-pokhmillya", "pokhmillya", "Крапельниця від похмілля в Черкасах — швидке відновлення | KAPELKA",
         desc, ld_service("Крапельниця від похмілля", desc, faqs), body)


def dodomu():
    faqs = [
        ("Як швидко приїде лікар?", 'Зазвичай <span data-k="arrival_time">[час]</span> хвилин по Черкасах, залежно від району та завантаженості.'),
        ("Чи приїде лікар уночі?", "Так, ми працюємо цілодобово, без вихідних."),
        ("Чи дізнаються сусіди?", "Лікар приїжджає без маркованого авто й спецформи. Візит повністю конфіденційний."),
        ("Що, як вдома лікуватися неспокійно?", "Можна на кілька днів переїхати в наш домашній стаціонар: окрема кімната, тиша, медсестра поруч цілодобово."),
    ]
    desc = "Виклик лікаря-нарколога додому в Черкасах: крапельниця, детоксикація, консультація рідних. Анонімно, 24/7, по всіх районах міста. Ціна від [ціна] грн."
    body = "\n\n".join([
        sub_hero("Виїзд лікаря додому", "Без маркованого авто · 24/7", "Лікар приїде додому", "непомітно",
                 "З усім необхідним для крапельниці й детоксикації. Без маркованого авто й спецформи — сусіди не дізнаються. По всіх районах Черкас.",
                 'від <b><span data-price="dodomu">[ціна]</span> грн</b><small>точну ціну лікар назве до початку</small>'),
        when(["людина не може або не хоче їхати з дому", "запій, абстиненція", "потрібна порада для рідних",
              "важливо, щоб ніхто не дізнався"]),
        steps([("Дзвінок", "Повідомляєте адресу й стан. Лікар підкаже, що робити до приїзду."),
               ("Огляд на місці", "Оцінка стану й протипоказань. Ціна — до початку."),
               ("Допомога", "Крапельниця, детоксикація, стабілізація стану."),
               ("План", "Рекомендації пацієнту й рідним, психолог і відновлення за бажанням.")]),
        promise(), faq(faqs), booking(), others("narkoloh-dodomu")])
    page("narkoloh-dodomu", "dodomu", "Виклик нарколога додому в Черкасах — анонімно, цілодобово | KAPELKA",
         desc, ld_service("Виїзд лікаря-нарколога додому", desc, faqs), body)


def statsionar():
    faqs = [
        ("Чим домашній стаціонар відрізняється від лікарні?", "Це квартира, облаштована для відновлення: окрема кімната, кухня, тиша. Ніяких палат на кількох людей і лікарняних коридорів. Медсестра поруч цілодобово, лікар приходить на огляди."),
        ("Скільки днів потрібно?", "Залежить від стану. Скільки саме, лікар скаже після огляду й назве повну ціну до початку."),
        ("Чи можуть рідні навідуватися?", "Так, якщо це допомагає відновленню. Лікар порадить, як краще."),
        ("Це анонімно?", "Так. Без обліку й довідок, достатньо імені, яке ви оберете самі."),
        ("Скільки коштує доба?", 'Від <span data-price="statsionar">[ціна]</span> грн. Що входить у ціну, лікар скаже до початку, без доплат потім.'),
    ]
    desc = "Домашній стаціонар у Черкасах: кілька днів відновлення в затишній квартирі під наглядом медсестри 24/7. Детокс, сон, харчування, психолог. Анонімно. Від [ціна] грн за добу."
    inside = """    <section>
      <div class="wrap">
        <div class="head"><span class="eyebrow">Як влаштовано</span><h2>Що ви тут знайдете</h2>
          <p class="sub">Усе, щоб організм відновився, а людина відчула себе у безпеці.</p></div>
        <div class="grid4">
          <article class="glass p-item"><span class="ico">🛏️</span><h3>Своя кімната</h3><p>Тиша, зручне ліжко, можна відпочити й виспатися.</p></article>
          <article class="glass p-item"><span class="ico">🍲</span><h3>Кухня й харчування</h3><p>Домашня обстановка замість лікарняної їдальні.</p></article>
          <article class="glass p-item"><span class="ico">👩‍⚕️</span><h3>Медсестра 24/7</h3><p>Поруч удень і вночі, лікар приходить на огляди.</p></article>
          <article class="glass p-item"><span class="ico">💬</span><h3>Психолог</h3><p>Розмова й план відновлення, підтримка рідних.</p></article>
        </div>
      </div>
    </section>

    <section class="soft">
      <div class="wrap">
        <div class="head"><span class="eyebrow">Фото</span><h2>Тут спокійно</h2></div>
        <div class="gallery">
          <figure class="ph big"><img src="../img/kimnata.webp" alt="Кімната для відновлення в стаціонарі KAPELKA" loading="lazy"><figcaption>Кімната</figcaption></figure>
          <figure class="ph"><img src="../img/kukhnya.webp" alt="Кухня-вітальня в стаціонарі KAPELKA" loading="lazy"><figcaption>Кухня-вітальня</figcaption></figure>
          <figure class="ph"><img src="../img/likar-kabinet.webp" alt="Лікар KAPELKA під час огляду" loading="lazy"><figcaption>Огляд лікаря</figcaption></figure>
        </div>
      </div>
    </section>"""
    body = "\n\n".join([
        sub_hero("Домашній стаціонар", "Анонімно · медсестра 24/7 · Черкаси", "Відновлення", "як удома",
                 "Кілька днів у затишній квартирі замість лікарняної палати: детоксикація, сон, харчування й психолог. Медсестра поруч цілодобово, один лікар веде вас до кінця.",
                 'від <b><span data-price="statsionar">[ціна]</span> грн</b> за добу<small>точну ціну лікар назве до початку</small>'),
        inside,
        steps([("Дзвінок", "Розповідаєте про стан. Лікар підкаже, чи підходить стаціонар."),
               ("Огляд і ціна", "Лікар оглядає, називає кількість днів і повну ціну до початку."),
               ("Кілька днів відновлення", "Крапельниці, сон, харчування, нагляд медсестри цілодобово."),
               ("План на далі", "Психолог, рекомендації вам і рідним. Лікар лишається на зв'язку.")]),
        when(["вдома неспокійно або немає кому доглянути", "запій кілька днів, потрібен нагляд",
              "хочеться вирватися з обстановки, що тягне назад", "після крапельниці потрібен час відновитися"],
             title="Кому підходить"),
        faq(faqs), booking(), others("statsionar")])
    page("statsionar", "statsionar", "Домашній стаціонар у Черкасах — відновлення як удома, анонімно | KAPELKA",
         desc, ld_service("Домашній стаціонар", desc, faqs), body)


def pryvatnist():
    body = sub_hero("Обробка даних", "Мінімум даних · 90 днів", "Як ми обробляємо", "ваші дані",
                    "Коротко: беремо лише номер телефону й, за бажанням, ім'я, щоб зв'язатися щодо запису. Через 90 днів заявка видаляється.") + """

    <section>
      <div class="wrap"><div class="legal glass">
        <p class="draft"><b>Чернетка.</b> Текст має перевірити юрист до запуску сайту для пацієнтів. Дані в квадратних дужках треба заповнити.</p>

        <h2>Хто обробляє дані</h2>
        <p>Володілець даних: [повна назва ФОП або ТОВ, код ЄДРПОУ / РНОКПП], м. Черкаси, <span data-k="address">[адреса]</span>. Контакт: <a href="tel:+380000000000"><span data-k="phone_display">+380 00 000 00 00</span></a>.</p>

        <h2>Які дані збирає форма</h2>
        <ul>
          <li>номер телефону (обов'язково);</li>
          <li>ім'я або псевдонім (необов'язково, справжнє ім'я не потрібне);</li>
          <li>обрана послуга, бажана дата й час, зручний спосіб зв'язку;</li>
          <li>час надсилання заявки й час, коли ви дали згоду.</li>
        </ul>
        <p>Ми не просимо описувати симптоми, діагнози чи скарги. Будь ласка, не пишіть їх у формі. Про стан здоров'я лікар запитає під час розмови.</p>

        <h2>Навіщо</h2>
        <p>Щоб зв'язатися з вами, погодити час і нагадати про запис. Дані не використовуються для реклами й не передаються іншим особам, крім технічних сервісів нижче.</p>

        <h2>Де зберігаються</h2>
        <ul>
          <li><b>Supabase</b> — база даних заявок, сервер у [регіон, напр. Франкфурт, ЄС]. Доступ мають лише адміністратори клініки за паролем.</li>
          <li><b>Cloudflare</b> — хостинг сайту й захист форми від спаму (Turnstile).</li>
          <li><b>Telegram</b> — адміністратор отримує лише повідомлення «Нова заявка №…», без вашого телефону й імені.</li>
        </ul>

        <h2>Скільки зберігаються</h2>
        <p>Заявка автоматично видаляється через 90 днів після надсилання. Якщо ви стали пацієнтом, медична документація ведеться окремо, за правилами МОЗ, і на цьому сайті не зберігається.</p>

        <h2>Ваші права</h2>
        <p>Ви можете дізнатися, які ваші дані ми зберігаємо, виправити їх або попросити видалити раніше. Для цього зателефонуйте нам. Також ви маєте право звернутися до Уповноваженого Верховної Ради України з прав людини.</p>
      </div></div>
    </section>"""
    ld = {"@context": "https://schema.org", "@type": "WebPage", "name": "Як ми обробляємо ваші дані"}
    page("pryvatnist", None, "Як ми обробляємо ваші дані | KAPELKA",
         "Які дані збирає форма заявки KAPELKA, навіщо, де і скільки вони зберігаються.", ld, body)


if __name__ == "__main__":
    zapiy(); pokhmillya(); dodomu(); statsionar(); pryvatnist()
