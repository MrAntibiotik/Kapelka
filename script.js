// Шапка, меню на телефоні, поява блоків, заглушки для фото.
document.documentElement.classList.add('js');

const bar = document.querySelector('.bar');
const onScroll = () => bar && bar.classList.toggle('scrolled', window.scrollY > 8);
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

// Меню на телефоні й планшеті
const menuBtn = document.querySelector('.menu-btn');
const nav = document.getElementById('nav');
if (menuBtn && nav) {
  const close = () => { nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); };
  menuBtn.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', String(open));
  });
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  document.addEventListener('click', (e) => { if (!e.target.closest('.bar')) close(); });
}

// Фото, яких ще немає, прибираються — лишається заглушка «Тут буде ваше фото»
document.querySelectorAll('.ph img').forEach((img) => {
  const drop = () => img.remove();
  if (img.complete && img.naturalWidth === 0) drop(); else img.addEventListener('error', drop);
});

// Поява блоків при прокрутці
const items = document.querySelectorAll('.head, .glass, .vs-row, .ph, .doc > div, .alert');
items.forEach((el) => {
  const sib = [...el.parentElement.children].filter((c) => c.matches('.glass, .vs-row, .ph'));
  el.style.setProperty('--d', `${Math.min(Math.max(sib.indexOf(el), 0), 4) * 0.07}s`);
  el.classList.add('rv');
});
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('on'); io.unobserve(e.target); } });
  }, { threshold: 0.1, rootMargin: '0px 0px -30px 0px' });
  items.forEach((el) => io.observe(el));
} else {
  items.forEach((el) => el.classList.add('on'));
}

// Нижня панель «Подзвонити / Telegram / Viber» з'являється, коли кнопки першого екрана сховалися
const dock = document.querySelector('.dock');
const cta = document.querySelector('.hero .cta');
if (dock && cta && 'IntersectionObserver' in window) {
  new IntersectionObserver(([e]) => dock.classList.toggle('show', !e.isIntersecting && e.boundingClientRect.top < 0))
    .observe(cta);
} else if (dock) {
  dock.classList.add('show');
}
