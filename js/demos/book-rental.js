// Shows demos/book-planet (the app itself) with sign-in shortcuts and a panel for the Laravel side of things.
import { esc } from './util.js';

export const meta = { title: 'Online Book Rental', badge: 'Browser demo, sample data' };

// Subjects and text from app/Mail, app/Notifications and resources/views/emails/rental
const MAILS = {
  VerifyEmailQueue: () => ['Welcome to Planet Library - Please Verify Your Email', 'Hello!', 'Thank you for registering for an account at Planet Library!', 'Verify Email Address'],
  RentalRequestedMail: (m) => ['Rental Requested Mail', "You've Placed a Rental Request!", `Thank you for your interest in renting ${m.title} from our collection. Your rental request has been received and is currently being processed. We will notify you once your request has been reviewed and approved.`, 'Planet Library'],
  RentalApproved: () => ['Rental Approved', 'Your Rental Request Has Been Approved!', 'Attend to Planet Library to pick up your book and enjoy reading! If you have any questions, feel free to contact us.', 'Go to Book Planet'],
  RentalRejected: () => ['Rental Rejected', 'Rental Request has been Rejected', 'We regret to inform you that your rental request has been rejected. If you have any questions, feel free to contact us.', 'Go to Book Planet'],
  RentalExpireSoon: (m) => ['Rental Expire Soon', 'Rental Expiring Soon', `Dear ${m.to}, We wanted to remind you that your rental for the book "${m.title}" is expiring in 3 days on ${m.date}. Please make sure to return the book on time to avoid any late fees.`, 'Go to Planet Library'],
  RentalExpireToday: (m) => ['Rental Expire Today', 'Rental Expires Today', `Dear ${m.to}, We wanted to remind you that your rental for the book "${m.title}" is expiring today on ${m.date}. Please make sure to return the book on time to avoid any late fees.`, 'Go to Planet Library'],
};

function mailHtml(mail, open) {
  const [subject, title, body, button] = MAILS[mail.name](mail);
  const action = mail.name === 'VerifyEmailQueue' ? `<button class="btn btn--primary btn--sm" data-cmd="request" data-method="GET" data-path="/verify-email/1/hash">${button}</button>` : `<span>${button}</span>`;
  return `<details class="br-mail" ${open ? 'open' : ''}><summary>View email: ${esc(subject)}</summary><div><strong>${esc(title)}</strong><p>${esc(body)}</p>${action}</div></details>`;
}

const lineHtml = (l, open) => `<div class="api-line"><span class="api-m api-m--${esc(l.method)}">${esc(l.method)}</span> <span class="api-p">${esc(l.path)}</span>
  <span class="api-s api-s--${typeof l.status === 'string' ? 'q' : l.status >= 400 ? 'err' : 'ok'}">${esc(l.status)}</span>${l.note ? `<div class="api-note">${esc(l.note)}</div>` : ''}${l.mail ? mailHtml(l.mail, open) : ''}</div>`;

export function mount(root) {
  root.innerHTML = `<div class="br">
    <div class="br-bar">
      <span class="muted small">Sign in as</span>
      <div class="seg" role="group" aria-label="Sign in as"><button data-cmd="signIn" data-role="student" aria-pressed="false">Student</button><button data-cmd="signIn" data-role="admin" aria-pressed="false">Admin</button></div>
      <p class="demo-hint"></p>
      <button class="btn btn--ghost btn--sm" data-toggle aria-expanded="false" aria-controls="br-side">Laravel activity</button>
      <button class="btn btn--ghost btn--sm" data-cmd="reset">Reset</button>
    </div>
    <div class="br-stage">
      <div class="br-frame"><iframe src="demos/book-planet/index.html" title="Book Planet app"></iframe></div>
      <aside class="br-side" id="br-side" hidden>
        <h3>Try the backend</h3>
        <div class="br-try">
          <button class="btn btn--ghost btn--sm" data-cmd="cron">Run the daily 8:00 expiry job</button>
          <button class="btn btn--ghost btn--sm" data-cmd="request" data-method="DELETE" data-path="/books/1" data-student>Delete a book as a student</button>
          <div class="br-try__row"><button class="btn btn--ghost btn--sm" data-cmd="api">POST /api/books</button>
            <select aria-label="Passport token"><option value="none">No token</option><option value="read-books">Scope: read-books</option><option value="add-books">Scope: add-books</option></select></div>
        </div>
        <h3>What Laravel does</h3>
        <div class="br-log" aria-live="polite"></div>
      </aside>
    </div></div>`;

  const $ = (sel) => root.querySelector(sel);
  const frame = $('iframe');
  const side = $('.br-side');
  const toggle = $('[data-toggle]');
  const showSide = (show) => { side.hidden = !show; toggle.setAttribute('aria-expanded', String(show)); };

  const hint = (role, path) => {
    if (path === '/email/verify') return 'Open the verification email in the Laravel activity panel.';
    if (role === 'admin') return 'Approve a request, then mark it picked up and returned.';
    if (role === 'student') return 'Rent a book, then sign in as admin to approve it.';
    return 'The student login is filled in. Press Sign In, or use a shortcut.';
  };

  const onMessage = (e) => {
    if (e.source !== frame.contentWindow || e.origin !== location.origin || e.data?.source !== 'book-planet') return;
    if (e.data.close) return root.closest('dialog')?.close();
    const { log, role, path } = e.data;
    root.querySelectorAll('[data-role]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.role === role)));
    $('[data-student]').hidden = role !== 'student';
    $('.demo-hint').textContent = hint(role, path);
    const verify = path === '/email/verify';
    $('.br-log').innerHTML = log.map((l, i) => lineHtml(l, verify && i === 0)).join('') || '<p class="muted small">Requests, events, emails and jobs appear here as you use the app.</p>';
    if (verify) showSide(true);
  };
  const onClick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b === toggle) return showSide(side.hidden);
    const { cmd, role, method, path } = b.dataset;
    if (cmd) frame.contentWindow.postMessage({ cmd, role, method, path, scope: $('select').value }, location.origin);
  };
  window.addEventListener('message', onMessage);
  root.addEventListener('click', onClick);
  return () => { window.removeEventListener('message', onMessage); root.removeEventListener('click', onClick); };
}
