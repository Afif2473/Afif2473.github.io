import { CONFIG } from './config.js';
import { initDemoModal } from './modal.js';
import { initVisitCounter } from './visits.js';

const get = (path) => path.split('.').reduce((o, k) => (o ? o[k] : undefined), CONFIG);

// Fill links from config.js and hide any whose value is empty.
function applyLinks() {
  document.querySelectorAll('[data-link]').forEach((el) => {
    const key = el.dataset.link;
    const value = get(key);
    if (!value) {
      el.setAttribute('data-hidden-link', '');
      return;
    }
    if (key === 'email') {
      el.href = `mailto:${value}`;
      if (!el.children.length && !el.textContent.trim()) el.textContent = value;
    } else {
      el.href = value;
    }
  });
  document.querySelectorAll('[data-requires]').forEach((el) => {
    if (!get(el.dataset.requires)) el.setAttribute('data-hidden-link', '');
  });
}

// mailto: does nothing on computers without a mail app, so a click also copies the address and offers Gmail.
function initEmail() {
  const { email } = CONFIG;
  if (!email) return;
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.setAttribute('role', 'status');
  document.body.append(toast);
  let timer = null;

  document.querySelectorAll('[data-link="email"]').forEach((el) => el.addEventListener('click', async () => {
    let copied = true;
    try { await navigator.clipboard.writeText(email); } catch { copied = false; }
    const text = document.createElement('span');
    text.textContent = copied ? `Copied ${email}` : `Email me at ${email}`;
    const gmail = document.createElement('a');
    gmail.href = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}`;
    gmail.target = '_blank';
    gmail.rel = 'noopener';
    gmail.textContent = 'Open in Gmail';
    toast.replaceChildren(text, gmail);
    toast.classList.add('is-visible');
    clearTimeout(timer);
    timer = setTimeout(() => toast.classList.remove('is-visible'), 8000);
  }));
}

function initNav() {
  const nav = document.querySelector('.nav');
  const toggle = document.querySelector('.nav__toggle');
  const menu = document.getElementById('nav-menu');

  const setOpen = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    menu.classList.toggle('is-open', open);
  };
  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });

  const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 8);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  // Highlight the nav link for the section in view.
  const links = [...document.querySelectorAll('.nav__link')];
  const byId = Object.fromEntries(links.map((a) => [a.getAttribute('href').slice(1), a]));
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const id = entry.target.id === 'experience' ? 'about' : entry.target.id;
      if (!byId[id]) return;
      links.forEach((a) => a.classList.toggle('is-active', a === byId[id]));
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  document.querySelectorAll('main section[id]').forEach((s) => observer.observe(s));
}

function initReveal() {
  const items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('is-visible'));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  items.forEach((el) => io.observe(el));
}

applyLinks();
initEmail();
initNav();
initReveal();
initDemoModal();
initVisitCounter();
document.getElementById('year').textContent = new Date().getFullYear();
