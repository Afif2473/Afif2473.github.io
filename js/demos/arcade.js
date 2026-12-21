import { CONFIG } from '../config.js';
import { esc } from './util.js';

const LIVE = CONFIG.projects.arcade.liveUrl;

export const meta = {
  title: 'Arcade Portal',
  badge: LIVE ? 'Live app' : 'Offline demo, sample data',
};

export function mount(root) {
  root.innerHTML = `
    <div class="arc">
      ${LIVE ? `
      <div class="arc-top">
        <div class="seg" role="group" aria-label="Demo mode">
          <button data-mode="live" aria-pressed="true">Live app</button>
          <button data-mode="offline" aria-pressed="false">Offline demo</button>
        </div>
        <span class="muted small arc-status" aria-live="polite"></span>
        <button class="btn btn--ghost btn--sm" data-toggle aria-expanded="false" hidden>API activity</button>
        <a class="btn btn--ghost btn--sm" href="${esc(LIVE)}" target="_blank" rel="noopener">Open in new tab ↗</a>
      </div>` : ''}
      <div class="arc-stage"></div>
    </div>`;

  const stage = root.querySelector('.arc-stage');
  const statusEl = root.querySelector('.arc-status');
  const toggle = root.querySelector('[data-toggle]');
  let stopOffline = null;
  let liveTimer = null;
  let probe = null;

  function showOffline(note) {
    clearTimeout(liveTimer);
    probe?.abort();
    stopOffline?.();
    setPressed('offline');
    if (statusEl) statusEl.textContent = note || 'Same app, no server. Sign in with any name to open Developer Studio.';
    stage.innerHTML = '';
    stopOffline = offlineDemo(stage);
  }

  function showLive() {
    stopOffline?.(); stopOffline = null;
    setPressed('live');
    statusEl.textContent = 'Connecting to the live server…';
    stage.innerHTML = `<iframe class="arc-frame" src="${esc(LIVE)}" title="Arcade Portal live app"
      sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-pointer-lock" allow="fullscreen; gamepad; autoplay"></iframe>`;
    stage.querySelector('iframe').addEventListener('load', () => {
      if (!stopOffline) statusEl.textContent = 'This is the real app, running on AWS EC2.';
    }, { once: true });

    // An iframe also fires "load" for error pages, so check separately that the server answers.
    probe?.abort();
    const check = new AbortController();
    probe = check;
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => check.abort('timeout'), 8000);
    fetch(LIVE, { mode: 'no-cors', cache: 'no-store', signal: check.signal })
      .then(() => clearTimeout(liveTimer))
      .catch(() => {
        if (probe === check && (!check.signal.aborted || check.signal.reason === 'timeout')) {
          showOffline('The live server did not respond, so the offline demo is shown instead.');
        }
      });
  }

  function setPressed(mode) {
    root.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    if (toggle) { toggle.hidden = mode === 'live'; toggle.setAttribute('aria-expanded', 'false'); }
    const badge = document.getElementById('demo-badge');
    if (badge) badge.textContent = mode === 'live' ? 'Live app' : 'Offline demo, sample data';
  }

  toggle?.addEventListener('click', () => {
    const side = stage.querySelector('.arc-side');
    side.hidden = !side.hidden;
    toggle.setAttribute('aria-expanded', String(!side.hidden));
  });

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]');
    if (!b) return;
    b.dataset.mode === 'live' ? showLive() : showOffline();
  });

  LIVE ? showLive() : showOffline();
  return () => { clearTimeout(liveTimer); probe?.abort(); stopOffline?.(); };
}

// ---------------- Offline demo ----------------
// demos/arcade is the portal's real front end. Its api.js answers the requests and reports them here.
const lineHtml = (l) => `<div class="api-line"><span class="api-m api-m--${esc(l.method)}">${esc(l.method)}</span> <span class="api-p">${esc(l.path)}</span>
  <span class="api-s api-s--${l.status < 400 ? 'ok' : 'err'}">${esc(l.status)}</span>${l.note ? `<div class="api-note">${esc(l.note)}</div>` : ''}</div>`;

function offlineDemo(root) {
  root.innerHTML = `<div class="arc-off">
    <iframe class="arc-frame" src="demos/arcade/index.html" title="Arcade Portal offline demo" allow="fullscreen; gamepad; autoplay"></iframe>
    <aside class="arc-side" id="arc-side" hidden>
      <h3>Test the upload checks</h3>
      <div class="arc-try">
        <button class="btn btn--ghost btn--sm" data-sample="clean">Upload a clean game</button>
        <button class="btn btn--ghost btn--sm" data-sample="slip">Try a Zip Slip attack</button>
        <button class="btn btn--ghost btn--sm" data-sample="type">Try a banned file type</button>
      </div>
      <h3>API activity</h3>
      <div class="arc-log" aria-live="polite"></div>
    </aside>
  </div>`;
  const frame = root.querySelector('iframe');

  const onMessage = (e) => {
    if (e.source !== frame.contentWindow || e.origin !== location.origin || e.data?.source !== 'arcade') return;
    root.querySelector('.arc-log').innerHTML = e.data.log.map(lineHtml).join('');
  };
  const onClick = (e) => {
    const kind = e.target.closest('[data-sample]')?.dataset.sample;
    if (kind) frame.contentWindow.postMessage({ cmd: 'sample', kind }, location.origin);
  };
  window.addEventListener('message', onMessage);
  root.addEventListener('click', onClick);
  return () => { window.removeEventListener('message', onMessage); root.removeEventListener('click', onClick); };
}
