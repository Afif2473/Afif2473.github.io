// Browser version of github.com/Afif2473/online-book-rental.
// The markup is ported from resources/views, and request() below stands in for routes/web.php and the controllers.
// Data lives in localStorage. The portfolio page around this one talks to it with postMessage (js/demos/book-rental.js).
import { LANG } from './lang.js';

const KEY = 'demo.bookPlanet.v2';
const DAY = 86400000;
const ADMIN = 1;
const STUDENT = 2;
const MAX_COVER = 2048 * 1024;
const app = document.getElementById('app');
const { bootstrap } = window;

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---------- sample data ----------
// Covers are uploads in the real app, so the sample books get drawn ones.
function drawnCover(title, author, bg, fg) {
  const lines = title.split(' ').reduce((acc, w) => {
    if (acc.length && `${acc.at(-1)} ${w}`.length <= 13) acc[acc.length - 1] += ` ${w}`; else acc.push(w);
    return acc;
  }, []);
  const top = 285 - (lines.length - 1) * 25;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600"><rect width="400" height="600" fill="${bg}"/>
    <rect width="22" height="600" fill="#000" opacity=".18"/><circle cx="330" cy="150" r="120" fill="${fg}" opacity=".14"/><circle cx="80" cy="480" r="90" fill="${fg}" opacity=".1"/>
    <g fill="${fg}" font-family="Georgia,serif" text-anchor="middle"><g font-size="44" font-weight="700">${lines.map((l, i) => `<text x="210" y="${top + i * 50}">${esc(l)}</text>`).join('')}</g>
    <text x="210" y="418" font-size="22">${esc(author)}</text></g></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function seed() {
  const now = Date.now();
  const b = (id, title, author, isbn, quantity, description, bg, fg) => ({ id, title, author, isbn, quantity, description, book_cover: bg ? drawnCover(title, author, bg, fg) : null });
  const r = (id, book_id, user_id, status, ago, due = null) => ({ id, book_id, user_id, status, created_at: now - ago * DAY, expires_at: due === null ? null : now + due * DAY });
  return {
    auth: null, lang: 'en', nextId: 100, log: [],
    users: [
      { id: ADMIN, name: 'admin', email: 'admin@example.com', role: 'admin', verified: true },
      { id: STUDENT, name: 'Demo Student', email: 'student@example.com', role: 'student', verified: true },
      { id: 3, name: 'Student A', email: 'a@example.com', role: 'student', verified: true },
      { id: 4, name: 'Student B', email: 'b@example.com', role: 'student', verified: true },
    ],
    books: [
      b(1, 'Clean Code', 'Robert C. Martin', '9780132350884', 3, 'Principles and habits for writing code that other people can read and change.', '#1e3a5f', '#f8fafc'),
      b(2, 'The Pragmatic Programmer', 'Hunt & Thomas', '9780135957059', 2, 'Practical advice on the craft of building software.', '#b45309', '#fff7ed'),
      b(3, 'Designing Data-Intensive Applications', 'Martin Kleppmann', '9781449373320', 0, 'How databases, queues and distributed systems work, and the trade-offs between them.', '#e7e5e4', '#7f1d1d'),
      b(4, 'Site Reliability Engineering', 'Beyer et al.', '9781491929124', 2, 'How Google runs its production systems.', '#115e59', '#ecfeff'),
      b(5, 'Atomic Habits', 'James Clear', '9780735211292', 4, 'Building good habits through small, repeated changes.', '#fef3c7', '#78350f'),
      b(6, 'Sapiens', 'Yuval Noah Harari', '9780062316097', 1, 'A short history of humankind.', '#7c2d12', '#ffedd5'),
    ],
    rentals: [
      r(50, 3, STUDENT, 'Picked Up', 11, 3), r(51, 5, 4, 'Picked Up', 17, -2), r(52, 6, 3, 'pending', 1), r(53, 1, STUDENT, 'returned', 40, -25),
      r(54, 4, STUDENT, 'approved', 2), r(55, 2, 4, 'Picked Up', 14, 0), r(56, 1, 3, 'pending', 0), r(57, 3, 3, 'rejected', 9),
    ],
  };
}

let s;
try { s = JSON.parse(localStorage.getItem(KEY)) || seed(); } catch { s = seed(); }
let url = new URL(s.auth ? '/dashboard' : '/login', 'http://app');
let session = {}; // flash data, shown once

// ---------- helpers named after the Laravel ones ----------
const user = () => s.users.find((u) => u.id === s.auth);
const isAdmin = () => user()?.role === 'admin'; // Gate::define('admin', ...)
const book = (id) => s.books.find((b) => b.id === id);
const userOf = (r) => s.users.find((u) => u.id === r.user_id);
const query = (k) => url.searchParams.get(k) ?? '';
const like = (value, term) => value.toLowerCase().includes(term.toLowerCase());
const date = (t) => (t ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }) : '');
const startOfDay = (t) => new Date(t).setHours(0, 0, 0, 0);
function __(key) {
  const [file, group, ...rest] = key.split('.');
  const found = file === 'message' ? LANG[s.lang].message[group]?.[rest.join('.')] : LANG[s.lang].json[key];
  return esc(found ?? key);
}

// ---------- activity log, shown by the portfolio page ----------
function log(method, path, status, note = '', mail = null) {
  s.log.unshift({ method, path, status, note, mail });
  s.log = s.log.slice(0, 40);
}
function mail(name, to, data = {}, queued = true) {
  log(queued ? 'QUEUE' : 'MAIL', name, queued ? 'queued' : 'sent', `To ${to.email}`, { name, to: to.name, ...data });
}
const rentalMail = (name, r, queued) => mail(name, userOf(r), { title: book(r.book_id).title, date: r.expires_at ? new Date(r.expires_at).toLocaleDateString('en-GB') : '' }, queued);

// ---------- router ----------
class Forbidden extends Error {}
const authorize = () => { if (!isAdmin()) throw new Forbidden('This action is unauthorized.'); };

function visit(path, flash = {}) { // a GET request
  url = new URL(path, 'http://app');
  session = flash;
  const p = url.pathname;
  if (p.startsWith('/lang/')) { s.lang = p.slice(6); url = new URL(visit.last || '/login', 'http://app'); return render(); }
  if (p.startsWith('/verify-email/')) {
    if (user()) { user().verified = true; log('GET', '/verify-email/{id}/{hash}', 302, 'Signed URL is valid. Email verified'); }
    return visit('/dashboard');
  }
  const guest = ['/', '/login', '/register', '/forgot-password'].includes(p);
  if (!guest && !user()) return visit('/login'); // auth middleware
  if (guest && user()) return visit('/dashboard');
  if (['/dashboard', '/settings'].includes(p) && !user().verified) return visit('/email/verify'); // verified middleware
  render();
}
const back = (flash) => visit(url.pathname + url.search, flash);

async function request(method, path, data = {}) {
  let m;
  try {
    const route = `${method} ${path}`;
    // Auth
    if (route === 'POST /login') return login(data);
    if (route === 'POST /register') return register(data);
    if (route === 'POST /forgot-password') {
      log('POST', path, 302);
      if (!s.users.some((u) => u.email === data.email)) return back({ errors: ["We can't find a user with that email address."], old: data });
      return back({ status: 'We have emailed your password reset link.' });
    }
    if (!user()) return visit('/login');
    if (route === 'POST /logout') { s.auth = null; log('POST', path, 302); return visit('/login'); }
    if (route === 'POST /email/verification-notification') { log('POST', path, 302); mail('VerifyEmailQueue', user()); return back({ message: 'Verification link sent!' }); }
    // Books
    if (route === 'POST /books') return await saveBook(method, path, data);
    if ((m = route.match(/^PUT \/books\/(\d+)$/))) return await saveBook(method, path, data, Number(m[1]));
    if ((m = route.match(/^DELETE \/books\/(\d+)$/))) {
      authorize();
      const id = Number(m[1]);
      s.books = s.books.filter((b) => b.id !== id);
      s.rentals = s.rentals.filter((r) => r.book_id !== id);
      log(method, path, 302, 'Its rentals are deleted too (cascade)');
      return visit('/books', { success: 'Book deleted successfully!' });
    }
    if ((m = route.match(/^POST \/books\/(\d+)\/rent$/))) return rent(path, book(Number(m[1])));
    // Rentals
    if ((m = route.match(/^PATCH \/rentals\/(\d+)\/(approve|reject|pickup|return)$/))) {
      authorize();
      return rentalActions[m[2]](path, s.rentals.find((r) => r.id === Number(m[1])));
    }
    if ((m = route.match(/^DELETE \/rentals\/(\d+)$/))) {
      s.rentals = s.rentals.filter((r) => r.id !== Number(m[1]));
      log(method, path, 302, 'Only the owner, only while pending');
      return back({ success: 'Rental request cancelled successfully.' });
    }
    // Settings
    if (route === 'PATCH /profile') {
      const u = user();
      log(method, path, 302);
      if (data.email !== u.email) u.verified = false;
      Object.assign(u, { name: data.name || u.name, email: data.email || u.email });
      return visit('/settings', { profile_updated: 'Profile updated successfully.' });
    }
    if (route === 'PUT /password') {
      const errors = {};
      if (!passwordOk(user(), data.current_password)) errors.current_password = 'The password is incorrect.';
      if (data.password.length < 8) errors.password = 'The password field must be at least 8 characters.';
      else if (data.password !== data.password_confirmation) errors.password = 'The password field confirmation does not match.';
      log(method, path, 302, Object.keys(errors).length ? 'Validation failed' : '');
      return back(Object.keys(errors).length ? { passwordErrors: errors } : { password_updated: 'Password updated successfully.' });
    }
    if (route === 'DELETE /profile') {
      if (!passwordOk(user(), data.password)) { log(method, path, 302, 'Validation failed'); return back({ deleteError: 'The password is incorrect.' }); }
      s.users = s.users.filter((u) => u.id !== s.auth);
      s.rentals = s.rentals.filter((r) => r.user_id !== s.auth);
      s.auth = null;
      log(method, path, 302, 'Account and its rentals deleted');
      return visit('/');
    }
  } catch (err) {
    if (!(err instanceof Forbidden)) throw err;
    log(method, path, 403, "Gate::authorize('admin') denied");
    render(err.message);
  }
}

// ---------- controllers ----------
// Passwords are never stored. The two demo accounts use "password"; accounts registered here accept any.
const passwordOk = (u, pw) => (u.id <= 4 ? pw === 'password' : Boolean(pw));

function login(data) {
  const u = s.users.find((x) => x.email === data.email);
  log('POST', '/login', 302, u && passwordOk(u, data.password) ? '' : 'Validation failed');
  if (!u || !passwordOk(u, data.password)) return visit('/login', { errors: ['These credentials do not match our records.'], old: data });
  s.auth = u.id;
  visit('/dashboard');
}
function register(data) {
  const errors = [];
  if (data.email !== data.email.toLowerCase()) errors.push('The email field must be lowercase.');
  if (s.users.some((u) => u.email === data.email)) errors.push('The email has already been taken.');
  if (data.password !== data.password_confirmation) errors.push('The password field confirmation does not match.');
  if (data.password.length < 8) errors.push('The password field must be at least 8 characters.');
  log('POST', '/register', 302, errors.length ? 'Validation failed' : '');
  if (errors.length) return visit('/register', { errors, old: data });
  const u = { id: s.nextId++, name: data.name, email: data.email, role: 'student', verified: false };
  s.users.push(u);
  s.auth = u.id;
  log('EVENT', 'Registered', 'fired');
  mail('VerifyEmailQueue', u);
  visit('/dashboard');
}

function rent(path, b) {
  if (b.quantity < 1) { log('POST', path, 302); return back({ error: 'Sorry this book is currently unavailable.' }); }
  const r = { id: s.nextId++, book_id: b.id, user_id: s.auth, status: 'pending', created_at: Date.now(), expires_at: null };
  s.rentals.push(r);
  log('POST', path, 302, 'Rental created as pending');
  log('EVENT', 'RentalRequested', 'fired', 'Listener: SendRentalConfirmationEmail');
  rentalMail('RentalRequestedMail', r, false);
  back({ success: 'rental application submitted! Waiting for admin approval.' });
}
const rentalActions = {
  approve(path, r) {
    const b = book(r.book_id);
    if (b.quantity <= 0) { log('PATCH', path, 302); return back({ error: 'Sorry, book currently unavailable.' }); }
    r.status = 'approved'; b.quantity -= 1;
    log('PATCH', path, 302, `Stock ${b.quantity + 1} → ${b.quantity}`);
    rentalMail('RentalApproved', r);
    back({ success: 'Rental request approved and student notified!' });
  },
  reject(path, r) {
    r.status = 'rejected';
    log('PATCH', path, 302);
    rentalMail('RentalRejected', r);
    back({ success: 'Rental request rejected' });
  },
  pickup(path, r) {
    Object.assign(r, { status: 'Picked Up', expires_at: Date.now() + 14 * DAY });
    log('PATCH', path, 302, 'expires_at = now + 14 days');
    back({ success: 'Book marked as picked up! Rental period has started.' });
  },
  return(path, r) {
    const b = book(r.book_id);
    r.status = 'returned'; b.quantity += 1;
    log('PATCH', path, 302, `Stock ${b.quantity - 1} → ${b.quantity}`);
    back({ success: 'Book marked as returned and inventory updated!' });
  },
};

// Shrinks an uploaded cover so it fits in localStorage.
async function storeCover(file) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 480 / img.width);
  const canvas = Object.assign(document.createElement('canvas'), { width: img.width * scale, height: img.height * scale });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.8);
}

// BookRequest rules and messages
async function saveBook(method, path, data, id) {
  authorize();
  const file = data.book_cover?.size ? data.book_cover : null;
  const errors = [];
  if (!data.title) errors.push('Error for Title: You cannot leave the book title blank.');
  if (!data.author) errors.push('The author field is required.');
  if (!/^\d+$/.test(data.isbn)) errors.push('Error for ISBN: Please enter a valid number without dashes or spaces.');
  if (s.books.some((b) => b.isbn === data.isbn && b.id !== id)) errors.push('Error for ISBN: A book with this exact ISBN already exists in the library.');
  if (!data.description) errors.push('The description field is required.');
  if (!(Number(data.quantity) >= 1)) errors.push('Error for Quantity: You must add at least 1 book to the stock.');
  if (file && !['image/jpeg', 'image/png', 'image/gif'].includes(file.type)) errors.push('The book cover field must be a file of type: jpeg, png, jpg, gif.');
  else if (file && file.size > MAX_COVER) errors.push('The book cover field must not be greater than 2048 kilobytes.');
  const fields = { title: data.title, author: data.author, isbn: data.isbn, description: data.description, quantity: Number(data.quantity) };
  if (file && !errors.length) {
    try { fields.book_cover = await storeCover(file); } catch { errors.push('The book cover field must be an image.'); }
  }
  log(method, path, 302, errors.length ? 'BookRequest validation failed' : file ? 'Cover stored on the public disk' : '');
  if (errors.length) return back({ errors });
  if (id) Object.assign(book(id), fields);
  else s.books.push({ id: s.nextId++, book_cover: null, ...fields });
  visit('/books', { success: id ? 'Book updated successfully!' : 'Book created Successfully!' });
}

// app/Console/Commands/SendExpiryNotifications.php, scheduled daily at 8:00
function runExpiryJob() {
  const today = startOfDay(Date.now());
  const dueIn = (r) => Math.round((startOfDay(r.expires_at) - today) / DAY);
  const out = s.rentals.filter((r) => r.status === 'Picked Up');
  out.filter((r) => dueIn(r) === 3).forEach((r) => rentalMail('RentalExpireSoon', r));
  out.filter((r) => dueIn(r) === 0).forEach((r) => rentalMail('RentalExpireToday', r));
  const late = out.filter((r) => dueIn(r) < 0);
  late.forEach((r) => { r.status = 'expired'; book(r.book_id).quantity += 1; });
  log('CRON', 'app:send-expiry-notifications', 'ran', `Found ${late.length} rentals to mark as expired.`);
  render();
}

// POST /api/books, guarded by CheckToken::using('add-books')
function callApi(scope) {
  if (scope === 'none') log('POST', '/api/books', 401, 'No token. Unauthenticated.');
  else if (scope !== 'add-books') log('POST', '/api/books', 403, `Token scope: ${scope}. Invalid scope(s) provided.`);
  else {
    const id = s.nextId++;
    s.books.push({ id, title: `Book added by API #${id}`, author: 'API client', isbn: String(9790000000000 + id), description: 'Added through POST /api/books.', quantity: 1, book_cover: null });
    log('POST', '/api/books', 201, 'Token scope: add-books. Book Added to collection successfully!');
  }
  render();
}

// ---------- views ----------
const alertBox = (kind, html) => `<div class="alert alert-${kind} alert-dismissible fade show rounded-3 border-0 shadow-sm" role="alert">${html}
  <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button></div>`;
const form = (method, action, inner, cls = 'd-inline') => `<form action="${action}" method="${method}" class="${cls}">${inner}</form>`;

// layouts/guest.blade.php
const guest = (slot) => `<div class="container-fluid vh-100"><div class="row h-100 align-items-center justify-content-center">
  <div class="col-12 col-md-5 d-flex flex-column align-items-center px-4">${slot}</div>
  <div class="col-md-6 d-none d-md-block p-4"><img src="images/shakespeare.png" alt="Planet Library Character" class="feature-image"></div></div></div>`;
const langPill = (cls) => Object.keys(LANG).map((l) => `<a href="/lang/${l}" class="btn btn-sm rounded-pill ${cls} px-4 py-2 fw-semibold border-0 ${s.lang === l ? 'bg-primary text-white' : 'bg-transparent text-secondary'}">${l.toUpperCase()}</a>`).join('');
const guestHead = () => `<div class="d-inline-flex mb-4 bg-white border rounded-pill p-1 shadow-sm" style="gap: 2px;">${langPill('')}</div>
  <div class="text-center mb-5"><div style="font-size: 3rem;"><img src="images/PL_Logo.png" alt="Planet Library Logo" style="height: 5rem;"></div>
  <h2 class="fw-bold mt-2" style="color: #111827;">Planet Library</h2></div>`;
const guestErrors = () => (session.errors ? `<div class="alert alert-danger pb-0"><ul class="mb-2">${session.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul></div>` : '');
const guestInput = (type, name, label, value = '') => `<div class="mb-3"><input type="${type}" class="form-control figma-input w-100" name="${name}" value="${esc(value)}" required placeholder="${label}" aria-label="${label}"></div>`;

// layouts/navigation.blade.php
function sidebar() {
  const item = (href, label, active) => `<li class="nav-item"><a class="nav-link fw-bold rounded-3 px-3 py-2 ${active ? 'active' : 'text-muted'}" style="font-size: 0.85rem; ${active ? 'background-color: #eff6ff; color: #3b82f6;' : ''}" href="${href}">${label}</a></li>`;
  const at = (p) => url.pathname === p;
  return `<nav id="sidebarMenu" class="col-md-3 col-lg-2 d-md-block collapse">
    <div class="bg-white rounded-4 p-4 d-flex flex-column" style="position: sticky; top: 1.5rem; height: calc(100vh - 3rem); overflow-y: auto; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.05);">
      <div class="d-inline-flex mb-4 bg-white border rounded-pill p-1 shadow-sm" style="gap: 2px;">${langPill('flex-fill')}</div>
      <div class="text-center mb-4"><img src="images/PL_Logo_whiteBG.png" alt="Logo" style="height: 60px; object-fit: contain;"></div>
      <h6 class="text-primary fw-bold text-uppercase mb-3 px-2" style="letter-spacing: 1px; font-size: 0.85rem;">${__('message.nav.Book Rental')}</h6>
      <ul class="nav flex-column mb-auto gap-2">
        ${item('/dashboard', __('message.nav.Active Rentals'), at('/dashboard'))}
        ${item('/books', __('message.nav.Book Collections'), at('/books'))}
        ${isAdmin() ? item('/report', __('message.nav.Report'), at('/report')) : ''}
        ${item('/settings', __('message.nav.Settings'), at('/settings'))}
      </ul>
      <div class="mt-auto pt-3 border-top d-flex justify-content-between align-items-center px-2">
        <div><span class="d-block fw-bold" style="color: #1f2937; font-size: 0.95rem;">${esc(user().name)}</span>
          <span class="text-muted" style="font-size: 0.8rem;">${isAdmin() ? 'Admin' : 'Student'}</span></div>
        ${form('POST', '/logout', `<button type="submit" class="btn btn-link text-danger text-decoration-none fw-bold p-0" style="font-size: 0.85rem;">${__('message.auth.Logout')}</button>`, 'm-0')}
      </div>
    </div></nav>`;
}
const page = (main) => `<div class="container-fluid" style="background-color: #f8fafc; min-height: 100vh;"><div class="row pt-4 px-3">
  ${sidebar()}<main class="col-md-9 ms-sm-auto col-lg-10 px-md-4">${main}</main></div></div>`;

const pageTitle = (label, title, sub) => `<div><span class="text-muted small text-uppercase fw-bold" style="letter-spacing: 1px;">${label}</span>
  <h2 class="fw-bold mb-1" style="color: #111827;">${title}</h2><p class="text-muted small mb-0">${sub}</p></div>`;
const cardCover = (b) => (b.book_cover
  ? `<img src="${esc(b.book_cover)}" class="card-img-top rounded-4" alt="Cover" style="height: 250px; object-fit: cover;">`
  : `<div class="card-img-top rounded-4 d-flex align-items-center justify-content-center text-muted" style="height: 250px; background-color: #f1f5f9;"><span class="small fw-bold text-uppercase" style="letter-spacing: 2px; color: #cbd5e1;">Book Cover</span></div>`);
const cardTitle = (b) => `<div class="overflow-hidden"><h5 class="fw-bold mb-1 text-truncate" style="max-width: 180px;">${esc(b.title)}</h5><p class="text-muted small mb-0">${esc(b.author)}</p></div>`;
const empty = (text) => `<div class="col-12"><div class="alert alert-light border-0 rounded-4 text-center py-5 shadow-sm"><p class="text-muted mb-0 fw-bold">${text}</p></div></div>`;
const A = 'message.Actions.'; const M1 = 'message.menu1.'; const M2 = 'message.Menu2.'; const M3 = 'message.Menu3.'; const M4 = 'message.Menu4.';

function rentalFilter(placeholder) {
  const opts = [['all', `${M1}All statuses`], ['pending', `${A}Pending`], ['approved', `${A}Approved`], ['picked up', `${A}Picked Up`], ['rejected', `${A}Rejected`], ['returned', `${A}Returned`], ['expired', `${A}Expired`]];
  return `<form method="GET" action="/dashboard" class="row g-2 mb-4 mt-2">
    <div class="col-md-5"><input type="text" name="search" class="form-control rounded-pill px-4" placeholder="${placeholder}" aria-label="${placeholder}" value="${esc(query('search'))}"></div>
    <div class="col-md-3"><select name="status" class="form-select rounded-pill px-4" aria-label="${__(`${M1}Status`)}">${opts.map(([v, k]) => `<option value="${v}" ${query('status') === v ? 'selected' : ''}>${__(k)}</option>`).join('')}</select></div>
    <div class="col-md-2"><button type="submit" class="btn btn-primary rounded-pill px-4 w-100">${__(`${M1}Filter`)}</button></div>
    <div class="col-md-2"><a href="/dashboard" class="btn btn-outline-secondary rounded-pill px-4 w-100">${__(`${M1}Clear`)}</a></div></form>`;
}
const bookFilter = (placeholder, search, clear) => `<form method="GET" action="/books" class="row g-2 mb-4 mt-2">
  <div class="col-md-8"><input type="text" name="search" class="form-control rounded-pill px-4" placeholder="${placeholder}" aria-label="${placeholder}" value="${esc(query('search'))}"></div>
  <div class="col-md-2"><button type="submit" class="btn btn-primary w-100 rounded-pill">${search}</button></div>
  <div class="col-md-2"><a href="/books" class="btn btn-outline-secondary w-100 rounded-pill">${clear}</a></div></form>`;

// books/partials/create.blade.php and edit.blade.php
function bookPanel(b) {
  const id = b ? `editBookOffcanvas${b.id}` : 'addBookOffcanvas';
  const preview = b ? `editBookCoverPreview${b.id}` : 'createBookCoverPreview';
  const tr = b ? (x) => x : __; // the edit form is not translated in the app
  const label = (text) => `<span class="form-label d-block text-muted fw-bold" style="font-size: 0.8rem; letter-spacing: 0.5px;">${tr(text)}</span>`;
  const input = (name, text, value, ph, extra = '') => `<label class="d-block mb-3">${label(text)}<input type="text" name="${name}" class="form-control border-0 rounded-3 px-3 py-2" style="background-color: #f1f5f9;" value="${esc(value)}" placeholder="${ph}" required ${extra}></label>`;
  return `<div class="offcanvas offcanvas-end w-75 border-0 shadow" tabindex="-1" id="${id}" aria-label="${b ? 'Edit Book' : __('Add New Book')}" style="width: 400px; border-top-left-radius: 1.5rem; border-bottom-left-radius: 1.5rem;">
    <div class="offcanvas-header px-4 pt-4 pb-2"><h5 class="offcanvas-title fw-bold">${b ? `Edit Book ${esc(b.title)}` : __('Add New Book')}</h5>
      <button type="button" class="btn-close shadow-none" data-bs-dismiss="offcanvas" aria-label="Close"></button></div>
    <div class="offcanvas-body px-4 pb-4"><form action="${b ? `/books/${b.id}` : '/books'}" method="${b ? 'PUT' : 'POST'}" class="d-flex flex-column h-100">
      ${input('title', 'BOOK TITLE', b?.title, b ? '' : 'e.g. The Great Gatsby')}
      ${input('author', 'AUTHOR', b?.author, b ? '' : 'e.g. F. Scott Fitzgerald')}
      ${input('isbn', 'ISBN', b?.isbn, b ? '' : 'e.g. 978-0743273565')}
      <div class="mb-4"><div class="row g-3"><label class="col-6">${label('QUANTITY')}<input type="number" name="quantity" class="form-control border-0 rounded-3 px-3 py-2" style="background-color: #f1f5f9;" min="0" value="${b?.quantity ?? 1}" required></label></div></div>
      <div class="mb-4 book-cover-field">${label(b ? 'UPDATE COVER IMAGE' : 'BOOK COVER IMAGE')}
        <div class="rounded-4 p-3 bg-light" style="border: 2px dashed #cbd5e1;">
          <div class="book-cover-preview mb-3 ${b?.book_cover ? '' : 'd-none'}" data-book-cover-preview-wrap><img id="${preview}" src="${esc(b?.book_cover)}" alt="Selected book cover preview" class="w-100 rounded-3" data-current-src="${esc(b?.book_cover)}" style="height: 220px; object-fit: cover;"></div>
          <input type="file" name="book_cover" class="form-control border-0 rounded-3 px-3 py-2 bg-white" accept="image/*" aria-label="Book cover image" data-book-cover-input data-preview-target="#${preview}">
          <div class="form-text small mt-2">${b ? 'Leave blank to keep the current cover. ' : ''}${tr('Accepted formats: JPG, PNG, GIF. Max size: 2MB.')}</div></div></div>
      <label class="d-block mb-3">${label('DESCRIPTION')}<textarea name="description" class="form-control border-0 rounded-3" rows="5" style="background-color: #f1f5f9;" placeholder="${b ? '' : __('Synopsis of the book')}" required>${esc(b?.description)}</textarea></label>
      <div class="mt-auto pt-4 border-top">
        ${b ? '<button type="submit" class="btn btn-warning w-100 rounded-pill py-2 fw-bold text-dark">Update Book</button>' : `<button type="submit" class="btn btn-primary w-100 rounded-pill py-2 fw-bold">${__('Save')}</button>`}
        <button type="button" class="btn btn-light w-100 rounded-pill py-2 mt-2 fw-bold text-muted" data-bs-dismiss="offcanvas">${tr('Cancel')}</button></div>
    </form></div></div>`;
}

function reportData() {
  const count = (st) => s.rentals.filter((r) => r.status === st).length;
  return {
    totalBooks: s.books.length, totalUsers: s.users.filter((u) => u.role !== 'admin').length, totalRentals: s.rentals.length,
    active: count('approved') + count('Picked Up'), pending: count('pending'), returned: count('returned'), rejected: count('rejected'), expired: count('expired'),
    popular: s.books.map((b) => ({ ...b, n: s.rentals.filter((r) => r.book_id === b.id).length })).sort((x, y) => y.n - x.n),
  };
}

const views = {
  '/login': () => guest(`${guestHead()}<form method="POST" action="/login" class="w-100" style="max-width: 350px;">${guestErrors()}
    ${guestInput('email', 'email', __('message.auth.Email'), session.old?.email ?? 'student@example.com')}${guestInput('password', 'password', __('message.auth.Password'), 'password')}
    <div class="mb-4 d-flex justify-content-between align-items-center"><div class="d-flex align-items-center"><input id="remember_me" type="checkbox" class="form-check-input mt-0 me-2" name="remember"><label for="remember_me" class="form-check-label text-muted" style="font-size: 0.85rem;">${__('message.auth.Remember Me')}</label></div>
      <a href="/forgot-password" class="text-decoration-none" style="font-size: 0.85rem; color: #3b82f6;">${__('message.auth.Forgot password')}</a></div>
    <div class="mb-3"><button type="submit" class="w-100 figma-btn">${__('message.auth.Sign In')}</button></div>
    <div class="text-start"><a href="/register" class="text-decoration-none" style="font-size: 0.85rem; color: #3b82f6;">${__('message.auth.No Account?')}</a></div></form>`),

  '/register': () => guest(`${guestHead()}<form method="POST" action="/register" class="w-100" style="max-width: 350px;" autocomplete="off">${guestErrors()}
    ${guestInput('text', 'name', __('message.auth.Name'), session.old?.name)}${guestInput('email', 'email', __('message.auth.Email'), session.old?.email)}
    ${guestInput('password', 'password', __('message.auth.Password'))}${guestInput('password', 'password_confirmation', __('message.auth.Confirm Password'))}
    <div class="mb-3"><button type="submit" class="w-100 figma-btn">${__('message.auth.Sign Up')}</button></div>
    <div class="text-start"><a href="/login" class="text-decoration-none" style="font-size: 0.85rem; color: #3b82f6;">${__('message.auth.Have an account?')}</a></div></form>`),

  '/forgot-password': () => guest(`<div class="text-center mb-4"><div style="font-size: 3rem;"><img src="images/PL_Logo.png" alt="Planet Library Logo" style="height: 5rem;"></div><h3 class="fw-bold mt-2" style="color: #111827;">Reset Password</h3></div>
    <div class="mb-4 text-muted text-center" style="font-size: 0.9rem;">Forgot your password? No problem. Just let us know your email address and we will email you a password reset link that will allow you to choose a new one.</div>
    ${session.status ? `<div class="alert alert-success mb-4" style="font-size: 0.85rem;">${esc(session.status)}</div>` : ''}
    <form method="POST" action="/forgot-password" class="w-100" style="max-width: 350px;">${guestErrors()}${guestInput('email', 'email', 'Enter your email', session.old?.email)}
      <div class="d-flex justify-content-between align-items-center"><a href="/login" class="text-decoration-none text-muted" style="font-size: 0.85rem;">Back to login</a>
      <button type="submit" class="figma-btn px-4 border-0 rounded-pill text-white fw-bold" style="background-color: #3b82f6; padding: 0.5rem 1rem;">Email Reset Link</button></div></form>`),

  '/email/verify': () => `<div class="container d-flex justify-content-center align-items-center" style="min-height: 100vh; background-color: #f8fafc;"><div class="bg-white rounded-4 shadow-sm p-5" style="max-width: 500px; width: 100%;">
    <div class="text-center mb-4"><img src="images/PL_Logo.png" alt="Planet Library Logo" style="height: 4rem;"><h3 class="fw-bold mt-3" style="color: #111827;">Verify Your Email</h3></div>
    <p class="text-muted text-center mb-4">Thanks for signing up! Before getting started, could you verify your email address by clicking on the link we just emailed to you? If you didn't receive the email, we will gladly send you another.</p>
    ${session.message ? '<div class="alert alert-success border-0 rounded-3 text-center mb-4">A new verification link has been sent to the email address you provided during registration.</div>' : ''}
    <div class="d-flex flex-column gap-3 mt-4">${form('POST', '/email/verification-notification', '<button type="submit" class="btn btn-primary w-100 rounded-pill py-2 fw-bold">Resend Verification Email</button>', 'w-100 m-0')}
      ${form('POST', '/logout', '<button type="submit" class="btn btn-link text-danger text-decoration-none fw-bold p-0">Log out</button>', 'w-100 m-0 text-center')}</div></div></div>`,

  '/dashboard': () => {
    const st = query('status'); const term = query('search');
    const rentals = s.rentals
      .filter((r) => isAdmin() || r.user_id === s.auth)
      .filter((r) => !st || st === 'all' || r.status.toLowerCase() === st)
      .filter((r) => like(book(r.book_id).title, term) || like(isAdmin() ? userOf(r).name : book(r.book_id).author, term))
      .sort((a, b) => b.created_at - a.created_at);
    const flash = (session.success ? alertBox('success', esc(session.success)) : '') + (session.error ? alertBox('danger', esc(session.error)) : '');
    if (isAdmin()) {
      const cls = { approved: 'approved', 'Picked Up': 'picked_up', pending: 'pending', returned: 'returned', expired: 'expired' };
      const act = (r, name, label, color) => form('PATCH', `/rentals/${r.id}/${name}`, `<button class="btn btn-sm btn-${color}">${__(label)}</button>`);
      return page(`${flash}<div class="d-flex justify-content-between flex-wrap flex-md-nowrap align-items-center pb-2 mb-3 border-bottom"><h1 class="h2 fw-bold">${__(`${M1}Admin Dashboard`)}</h1></div>
        <h4 class="mt-3">${__(`${M1}Manage Rental Requests`)}</h4>${rentalFilter(__('Search student or book title'))}
        <div class="bg-white rounded-4 shadow-sm p-3 table-responsive"><table class="table align-middle border-light"><thead class="table-light"><tr>${['Student', 'Book', 'Requested At', 'Expiry Date', 'Status', 'Actions'].map((h) => `<th>${__(M1 + h)}</th>`).join('')}</tr></thead><tbody>
        ${rentals.map((r) => `<tr><td>${esc(userOf(r).name)}</td><td>${esc(book(r.book_id).title)}</td><td>${date(r.created_at)}</td><td>${date(r.expires_at)}</td>
          <td><span class="badge-${cls[r.status] || 'rejected'}">${__(r.status[0].toUpperCase() + r.status.slice(1))}</span></td>
          <td>${r.status === 'pending' ? `${act(r, 'approve', `${A}Approve`, 'success')} ${act(r, 'reject', `${A}Reject`, 'danger')}` : r.status === 'approved' ? act(r, 'pickup', `${A}Picked Up`, 'primary') : r.status === 'Picked Up' ? act(r, 'return', `${A}Returned`, 'primary') : ''}</td></tr>`).join('')
          || `<tr><td colspan="6" class="text-center text-muted py-4">${__(`${M1}no requests found`)}</td></tr>`}</tbody></table></div>`);
    }
    const foot = (r) => ({
      pending: form('DELETE', `/rentals/${r.id}`, `<button type="submit" class="btn btn-link text-danger text-decoration-none p-0 fw-bold" style="font-size: 0.8rem;" onclick="return confirm('Cancel request?')">${__(`${M1}Cancel`)}</button>`, 'm-0'),
      approved: `<span class="fw-bold" style="color: #3b82f6; font-size: 0.8rem;">${__(`${M1}Ready to pick up`)}</span>`,
      'Picked Up': `<span class="fw-bold" style="color: #10b981; font-size: 0.8rem;">${__(`${A}Picked Up`)}</span>`,
    }[r.status] || `<span class="text-muted fw-bold" style="font-size: 0.8rem;">${__(`${M1}See Details`)}</span>`);
    return page(`${flash}${pageTitle(__(`${M1}Dashboard`), __(`${M1}my rentals`), __(`${M1}Monitor your Rental Activities here`))}${rentalFilter(__(`${M1}Search student or book title`))}
      <div class="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-4">${rentals.map((r) => `<div class="col"><div class="card custom-card bg-white h-100 p-2">${cardCover(book(r.book_id))}
        <div class="card-body d-flex justify-content-between align-items-start px-3 py-3">${cardTitle(book(r.book_id))}
          ${r.status === 'Picked Up' ? '<span> - </span>' : `<span class="badge-${r.status}">${__(A + r.status[0].toUpperCase() + r.status.slice(1))}</span>`}</div>
        <div class="figma-card-footer mt-auto d-flex justify-content-between align-items-center"><div><span class="d-block text-muted" style="font-size: 0.65rem; font-weight: 700; letter-spacing: 1px;">${__(`${M1}Expires`)}</span>
          <span class="fw-bold" style="font-size: 0.85rem; color: #1f2937;">${date(r.expires_at) || '-'}</span></div><div>${foot(r)}</div></div></div></div>`).join('') || empty(__(`${M1}No rentals found`))}</div>`);
  },

  '/books': () => {
    const term = query('search');
    const books = s.books.filter((b) => like(b.title, term) || like(b.author, term) || like(b.isbn, term));
    const flash = session.success ? alertBox('success', esc(session.success)) : session.errors ? alertBox('danger', `<ul class="mb-0">${session.errors.map((e) => `<p>${esc(e)}</p>`).join('')}</ul>`) : '';
    if (isAdmin()) {
      return page(`${flash}<div class="d-flex justify-content-between flex-wrap flex-md-nowrap align-items-center pb-2 mb-3 border-bottom mt-2"><h1 class="h2 fw-bold">${__(`${M2}Manage Collections`)}</h1>
        <button class="btn btn-primary rounded-pill px-4" data-bs-toggle="offcanvas" data-bs-target="#addBookOffcanvas" aria-controls="addBookOffcanvas">${__(`${M2}Add New Book`)}</button>${bookPanel()}</div>
        ${bookFilter(__(`${M2}Search Book Title, Author, or ISBN`), __(`${M2}Search`), __(`${M2}Clear`))}
        <div class="bg-white rounded-4 shadow-sm p-3 table-responsive"><table class="table align-middle border-light"><thead class="table-light"><tr>${['Cover', 'Title', 'Author', 'ISBN', 'Stock', 'Actions'].map((h) => `<th>${__(M2 + h)}</th>`).join('')}</tr></thead><tbody>
        ${books.map((b) => `<tr><td>${b.book_cover ? `<img src="${esc(b.book_cover)}" alt="Cover" class="rounded" style="width: 40px; height: 60px; object-fit: cover;">` : '<div class="bg-light rounded d-flex align-items-center justify-content-center" style="width: 40px; height: 60px;"><span class="small text-muted">No</span></div>'}</td>
          <td class="fw-bold">${esc(b.title)}</td><td>${esc(b.author)}</td><td class="text-muted">${esc(b.isbn)}</td>
          <td>${b.quantity > 0 ? `<span class="badge bg-success">${b.quantity} ${__(`${M2}Available`)}</span>` : `<span class="badge bg-danger">${__(`${M2}Out of Stock`)}</span>`}</td>
          <td><button class="btn btn-sm btn-warning shadow-none" data-bs-toggle="offcanvas" data-bs-target="#editBookOffcanvas${b.id}" aria-controls="editBookOffcanvas${b.id}">${__(`${M2}Edit`)}</button>${bookPanel(b)}
            ${form('DELETE', `/books/${b.id}`, `<button type="button" class="btn btn-sm btn-danger" data-bs-toggle="modal" data-bs-target="#deleteBookModal${b.id}">${__(`${M2}Delete`)}</button>
              <div class="modal fade" id="deleteBookModal${b.id}" tabindex="-1" aria-label="${__(`${M2}Delete Book`)}" aria-hidden="true"><div class="modal-dialog"><div class="modal-content">
                <div class="modal-header"><h1 class="modal-title fs-5">${__(`${M2}Delete Book`)}</h1><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button></div>
                <div class="modal-body">${__(`${M2}Delete Confirmation`)}</div>
                <div class="modal-footer"><button type="button" class="btn btn-secondary" data-bs-dismiss="modal">${__(`${M2}Close`)}</button><button type="submit" class="btn btn-danger">${__(`${M2}Delete`)}</button></div></div></div></div>`)}</td></tr>`).join('')
          || `<tr><td colspan="6" class="text-center text-muted py-4">${__(`${M2}No books found`)}</td></tr>`}</tbody></table></div>`);
    }
    return page(`${flash}${pageTitle(__('Dashboard'), __('Book Collections'), __('Choose any book to rent'))}${bookFilter(__('Search Book title, Author, or ISBN'), __('Search'), __('Clear'))}
      <div class="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-4">${books.map((b) => `<div class="col"><div class="card custom-card bg-white h-100 p-2">${cardCover(b)}
        <div class="card-body d-flex justify-content-between align-items-start px-3 py-3 gap-2">${cardTitle(b)}${b.quantity > 0 ? `<span class="badge-approved">${__(`${M2}Available`)}</span>` : `<span class="badge-rejected">${__(`${M2}Out of Stock`)}</span>`}</div>
        <div class="overflow-auto figma-card-footer mt-auto d-flex justify-content-between align-items-center"><div><span class="d-block text-muted" style="font-size: 0.65rem; font-weight: 700; letter-spacing: 1px;">ISBN</span><span class="fw-bold text-truncate" style="font-size: 0.85rem; color: #1f2937;">${esc(b.isbn)}</span></div>
          <div class="d-flex gap-2"><button type="button" class="btn btn-light btn-sm rounded-pill px-3 fw-bold text-muted" data-bs-toggle="modal" data-bs-target="#bookModal${b.id}" style="font-size: 0.85rem;">${__(`${M2}Details`)}</button>
            ${b.quantity > 0 ? form('POST', `/books/${b.id}/rent`, `<button type="submit" class="btn btn-sm rounded-pill px-3 fw-bold" style="background-color: #eff6ff; color: #3b82f6; border: none; font-size: 0.85rem;">${__(`${M2}Rent`)}</button>`, 'm-0')
              : `<button class="btn btn-secondary text-truncate btn-sm rounded-pill px-3 fw-bold" style="font-size: 0.85rem;" disabled>${__(`${M2}Unavailable`)}</button>`}</div></div></div>
        <div class="modal fade" id="bookModal${b.id}" tabindex="-1" aria-labelledby="bookModalLabel${b.id}"><div class="modal-dialog modal-dialog-centered"><div class="modal-content border-0 rounded-4 shadow">
          <div class="modal-header border-0 pb-0"><h5 class="modal-title fw-bold" id="bookModalLabel${b.id}">${esc(b.title)}</h5><button type="button" class="btn-close shadow-none" data-bs-dismiss="modal" aria-label="Close"></button></div>
          <div class="modal-body pt-2"><p class="text-muted small mb-3">${__('By')} ${esc(b.author)} &bull; ISBN: ${esc(b.isbn)}</p>
            <div class="mb-3"><h6 class="fw-bold" style="font-size: 0.85rem;">${__(`${M2}Description`)}</h6><p class="text-muted" style="font-size: 0.9rem; white-space: pre-wrap;">${esc(b.description)}</p></div>
            <div class="d-flex justify-content-between align-items-center mt-4 p-3 rounded-3" style="background-color: #f8fafc;"><div><span class="d-block text-muted" style="font-size: 0.7rem; font-weight: 700; letter-spacing: 1px;">${__(`${M2}availability`)}</span>
              ${b.quantity > 0 ? `<span class="fw-bold text-success">${b.quantity} ${__(`${M2}in stock`)}</span>` : `<span class="fw-bold text-danger">${__(`${M2}Out of Stock`)}</span>`}</div></div></div></div></div></div></div>`).join('') || empty(__(`${M2}No books found`))}</div>`);
  },

  '/report': () => {
    authorize();
    const d = reportData();
    const stat = (k, n, color) => `<div class="col-md-3"><div class="card border-0 shadow-sm rounded-4 p-3 bg-white h-100"><h6 class="text-muted fw-bold text-uppercase mb-2" style="font-size: 0.8rem; letter-spacing: 1px;">${__(M3 + k)}</h6><h2 class="fw-bold mb-0 text-${color}">${n}</h2></div></div>`;
    const row = (k, n, cls = '') => `<li class="list-group-item border-0 d-flex justify-content-between align-items-center px-0"><span class="${cls}">${__(M3 + k)}</span><span class="fw-bold py-2 px-3">${n}</span></li>`;
    return page(`<div class="d-flex justify-content-between flex-wrap flex-md-nowrap align-items-center pb-2 mb-3 border-bottom mt-2"><h1 class="h2 fw-bold">${__(`${M3}Collection Report`)}</h1></div>
      <div class="mb-3 d-flex justify-content-end"><a href="/report/exportPDF" class="btn btn-primary">${__(`${M3}ExportPDF`)}</a></div>
      <div class="row g-4 mb-4">${stat('Total Books', d.totalBooks, 'primary')}${stat('Registered Users', d.totalUsers, 'success')}${stat('Total Rentals', d.totalRentals, 'info')}${stat('Active Rentals', d.active, 'success')}</div>
      <div class="row g-4 mb-4"><div class="col-md-6"><div class="card border-0 shadow-sm rounded-4 p-4 bg-white h-100"><h5 class="fw-bold mb-4">${__(`${M3}Rental Breakdown`)}</h5>
        <ul class="list-group list-group-flush">${row('Pending Approval', d.pending)}${row('Returned', d.returned)}${row('Rejected', d.rejected)}${row('Expired', d.expired, 'text-danger fw-bold')}</ul></div></div>
      <div class="col-md-6"><div class="card border-0 shadow-sm rounded-4 p-4 bg-white h-100"><h5 class="fw-bold mb-4">${__(`${M3}Ranking`)}</h5><div class="table-responsive"><table class="table table-borderless align-middle mb-0">
        <thead class="text-muted small text-uppercase" style="letter-spacing: 1px;"><tr><th class="ps-0 border-bottom pb-2">${__(`${M3}Title`)}</th><th class="border-bottom pb-2">${__(`${M3}Author`)}</th><th class="text-end pe-0 border-bottom pb-2">${__(`${M3}Rentals`)}</th></tr></thead>
        <tbody>${d.popular.map((b) => `<tr><td class="ps-0 py-3 fw-bold text-truncate" style="max-width: 150px;">${esc(b.title)}</td><td class="py-3 text-muted text-truncate" style="max-width: 120px;">${esc(b.author)}</td><td class="pe-0 py-3 text-end"><span class="badge bg-primary rounded-pill">${b.n}</span></td></tr>`).join('')}</tbody></table></div></div></div></div>
      <div class="modal fade" id="pdfPreview" tabindex="-1" aria-label="PDF preview"><div class="modal-dialog modal-lg"><div class="modal-content"><div class="modal-header"><h5 class="modal-title">book-planet-report.pdf</h5><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button></div>
        <div class="modal-body"><p class="text-muted small">Preview. The real app downloads this file.</p><iframe class="pdf-frame" title="Library Report"></iframe></div></div></div></div>`);
  },

  '/settings': () => {
    const u = user();
    const head = (t, sub) => `<header><h2>${__(M4 + t)}</h2><p class="mt-1">${__(M4 + sub)}</p></header>`;
    const field = (name, k, type, value = '', error = '') => `<div class="mb-2"><label for="f_${name}">${__(M4 + k)}</label><input type="${type}" id="f_${name}" name="${name}" class="mt-1 form-control figma-input w-50" value="${esc(value)}">${error ? `<ul class="mt-2 text-danger"><li>${esc(error)}</li></ul>` : ''}</div>`;
    const save = `<button type="submit" class="mt-3 btn btn-primary w-10 rounded-pill py-2 fw-bold">${__(`${M4}Save`)}</button>`;
    const box = (html) => `<div class="p-4 bg-white shadow">${html}</div>`;
    const e = session.passwordErrors || {};
    return page(`${box(`${session.profile_updated ? alertBox('success', esc(session.profile_updated)) : ''}${head('Profile Information', 'Update Profile')}${form('PATCH', '/profile', field('name', 'Name', 'text', u.name) + field('email', 'Email', 'email', u.email) + save, 'mt-6')}`)}
      ${box(`${session.password_updated ? alertBox('success', esc(session.password_updated)) : ''}${head('Update Password', 'Update pass message')}${form('PUT', '/password', field('current_password', 'Current Password', 'password', '', e.current_password) + field('password', 'New Password', 'password', '', e.password) + field('password_confirmation', 'Confirm Password', 'password') + save, 'mt-6')}`)}
      ${box(`${head('Delete Account', 'Delete Account Message')}${form('DELETE', '/profile', `<button type="button" data-bs-toggle="modal" data-bs-target="#confirm-user-deletion" class="btn btn-danger w-10 rounded-pill py-2 fw-bold">${__(`${M4}Delete Account`)}</button>
        <div class="modal fade" id="confirm-user-deletion" tabindex="-1" aria-label="${__(`${M4}Delete Account`)}" aria-hidden="true"><div class="modal-dialog"><div class="modal-content"><div class="modal-header"><h1 class="modal-title fs-5">${__(`${M4}Delete Account`)}</h1><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button></div>
          <div class="modal-body">${__(`${M4}delete confirmation`)} "<strong>${esc(u.name)}</strong>"?<p class="text-muted small mb-4">${__(`${M4}enter password`)}</p><div class="mb-3"><input type="password" class="form-control ${session.deleteError ? 'is-invalid' : ''}" name="password" placeholder="${__(`${M4}Password`)}" aria-label="${__(`${M4}Password`)}" required>${session.deleteError ? `<div class="invalid-feedback">${esc(session.deleteError)}</div>` : ''}</div></div>
          <div class="modal-footer"><button type="button" class="btn btn-secondary" data-bs-dismiss="modal">${__(`${M4}Cancel`)}</button><button type="submit" class="btn btn-danger">${__(`${M4}Delete`)}</button></div></div></div></div>`)}`)}`);
  },
};
views['/'] = views['/register'];

// report/exportPDF.blade.php
function exportPDF() {
  const d = reportData();
  log('GET', '/report/exportPDF', 200, 'DomPDF downloads book-planet-report.pdf');
  const el = document.getElementById('pdfPreview');
  el.querySelector('iframe').srcdoc = `<!DOCTYPE html><base href="${esc(document.baseURI)}"><style>body{font-family:sans-serif}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{border:1px solid #ddd;padding:8px;text-align:left}th{background-color:#f2f2f2}</style>
    <img src="images/PL_Logo_whiteBG.png" alt="Logo" style="height:60px;object-fit:contain"><h1>Library Report</h1><h3>General Overview</h3><p>Total Books: ${d.totalBooks}</p><p>Total Users: ${d.totalUsers}</p><p>Total Rentals: ${d.totalRentals}</p>
    <h3>Rental Breakdown</h3><p>Active: ${d.active}</p><p>Pending: ${d.pending}</p><p>Returned: ${d.returned}</p><p>Rejected: ${d.rejected}</p><p>Expired: ${d.expired}</p>
    <h3>Popular Books Ranking</h3><table><thead><tr><th>Book Title</th><th>Total Rentals</th></tr></thead><tbody>${d.popular.map((b) => `<tr><td>${esc(b.title)}</td><td>${b.n}</td></tr>`).join('')}</tbody></table>`;
  bootstrap.Modal.getOrCreateInstance(el).show();
  sync();
}

// ---------- rendering ----------
function sync() {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage full or disabled */ }
  if (parent !== window) parent.postMessage({ source: 'book-planet', log: s.log, role: user()?.role ?? null, path: url.pathname }, location.origin);
}
function render(forbidden = '') {
  // Remove Bootstrap's leftovers from open windows, as a full page load would.
  app.querySelectorAll('.modal.show').forEach((el) => bootstrap.Modal.getInstance(el)?.dispose());
  app.querySelectorAll('.offcanvas.show').forEach((el) => bootstrap.Offcanvas.getInstance(el)?.dispose());
  document.querySelectorAll('.modal-backdrop, .offcanvas-backdrop').forEach((el) => el.remove());
  document.body.removeAttribute('style');
  const isGuest = !forbidden && !user();
  document.body.className = isGuest ? 'guest' : '';
  document.documentElement.lang = s.lang;
  let html;
  try { html = forbidden ? null : (views[url.pathname] || views['/dashboard'])(); } catch (err) {
    if (!(err instanceof Forbidden)) throw err;
    forbidden = err.message;
    log('GET', url.pathname, 403, "Gate::authorize('admin') denied");
  }
  app.innerHTML = html ?? `<div class="http-error"><span>403 | ${esc(forbidden).toUpperCase()}</span><a class="btn btn-sm btn-outline-secondary" href="/books">Back to the app</a></div>`;
  visit.last = url.pathname + url.search;
  scrollTo(0, 0);
  sync();
}

// ---------- browser events stand in for HTTP ----------
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="/"]');
  if (!a) return;
  e.preventDefault();
  const path = a.getAttribute('href');
  if (path === '/report/exportPDF') exportPDF(); else visit(path);
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  const data = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));
  const method = f.getAttribute('method');
  const action = f.getAttribute('action');
  if (method === 'GET') visit(`${action}?${new URLSearchParams(data)}`); else request(method, action, data);
});
// Cover preview, from books/index.blade.php
document.addEventListener('change', (e) => {
  const input = e.target.closest('[data-book-cover-input]');
  if (!input) return;
  const preview = document.querySelector(input.dataset.previewTarget);
  const file = input.files[0];
  preview.src = file ? URL.createObjectURL(file) : preview.dataset.currentSrc;
  if (file) preview.onload = () => URL.revokeObjectURL(preview.src);
  preview.parentElement.classList.toggle('d-none', !file && !preview.dataset.currentSrc);
});
// Escape closes an open window in the app first, then the whole pop-up.
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && parent !== window && !document.querySelector('.modal.show, .offcanvas.show')) parent.postMessage({ source: 'book-planet', close: true }, location.origin);
}, true);

const commands = {
  signIn: ({ role }) => {
    const id = role === 'admin' ? ADMIN : STUDENT;
    if (!s.users.some((u) => u.id === id)) s.users.push(seed().users.find((u) => u.id === id));
    s.auth = id;
    user().verified = true;
    visit(role === 'admin' ? '/dashboard' : '/books');
  },
  request: ({ method, path }) => (method === 'GET' ? visit(path) : request(method, path)),
  cron: runExpiryJob,
  api: ({ scope }) => callApi(scope),
  reset: () => { s = seed(); visit('/login'); },
};
addEventListener('message', (e) => {
  if (e.source === parent && e.origin === location.origin && Object.hasOwn(commands, e.data?.cmd)) commands[e.data.cmd](e.data);
});

visit(url.pathname);
