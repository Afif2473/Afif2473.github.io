import { CONFIG } from '../config.js';
import { esc, load, save } from './util.js';

const LIVE = CONFIG.projects.arcade.liveUrl;

export const meta = {
  title: 'Arcade Portal',
  badge: LIVE ? 'Live app' : 'Simulated demo, sample data',
};

const LB_KEY = 'demo.arcade.leaderboard.v1';
const REL_KEY = 'demo.arcade.releases.v1';
const SEED_LB = [
  { name: 'nadia', score: 31 }, { name: 'haziq', score: 27 }, { name: 'mei', score: 24 },
  { name: 'arjun', score: 19 }, { name: 'sofea', score: 15 },
];
// Same whitelist and limit as ProcessGameZipUploadAction and config/games.php
const ALLOWED = ['html', 'htm', 'js', 'mjs', 'css', 'json', 'wasm', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'ico',
  'mp3', 'ogg', 'wav', 'aac', 'm4a', 'glb', 'gltf', 'bin', 'woff', 'woff2', 'ttf', 'otf', 'txt', 'xml', 'map'];
const MAX_FILES = 2000;
const GAME_SECONDS = 15;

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
        <a class="btn btn--ghost btn--sm" href="${esc(LIVE)}" target="_blank" rel="noopener">Open in new tab ↗</a>
      </div>` : ''}
      <div class="arc-stage"></div>
    </div>`;

  const stage = root.querySelector('.arc-stage');
  const statusEl = root.querySelector('.arc-status');
  let stopOffline = null;
  let liveTimer = null;
  let probe = null;

  function showOffline(note) {
    clearTimeout(liveTimer);
    probe?.abort();
    stopOffline?.();
    setPressed('offline');
    if (statusEl) statusEl.textContent = note || '';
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
    const badge = document.getElementById('demo-badge');
    if (badge) badge.textContent = mode === 'live' ? 'Live app' : 'Simulated demo, sample data';
  }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]');
    if (!b) return;
    b.dataset.mode === 'live' ? showLive() : showOffline();
  });

  LIVE ? showLive() : showOffline();
  return () => { clearTimeout(liveTimer); probe?.abort(); stopOffline?.(); };
}

// ---------------- Offline demo ----------------
function offlineDemo(root) {
  let tab = 'games';
  let lb = load(LB_KEY, SEED_LB);
  let releases = load(REL_KEY, []);
  let game = null; // running game state
  let lastScore = null;
  let uploadResult = '';
  const api = [];

  function logApi(line) { api.unshift(line); if (api.length > 6) api.pop(); }

  function render() {
    root.innerHTML = `
      <div class="demo-tabs">
        ${[['games', 'Games'], ['leaderboard', 'Leaderboard'], ['upload', 'Upload a game']]
          .map(([id, l]) => `<button class="demo-tab" data-tab="${id}" aria-selected="${tab === id}">${l}</button>`).join('')}
      </div>
      <div class="arc-body">${{ games: gamesView, leaderboard: lbView, upload: uploadView }[tab]()}</div>
      ${api.length ? `<div class="arc-api">${api.map((l) => `<div>${l}</div>`).join('')}</div>` : ''}`;
  }

  function gamesView() {
    if (game || lastScore !== null) return playerView();
    const card = (id, name, desc, hue, playable) => `
      <article class="arc-game">
        <div class="arc-game__art" style="--h:${hue}"><span>${esc(name[0])}</span></div>
        <div class="arc-game__body">
          <h4>${esc(name)}</h4><p class="muted small">${esc(desc)}</p>
          ${playable ? `<button class="btn btn--primary btn--sm" data-play="${id}">Play</button>`
            : `<a class="btn btn--ghost btn--sm" href="${esc(LIVE)}games/${id}" target="_blank" rel="noopener">Play on live site ↗</a>`}
        </div>
      </article>`;
    return `<div class="arc-grid">
      ${card('target-rush', 'Target Rush', 'Mini-game made for this demo: hit as many targets as you can in 15 seconds.', 210, true)}
      ${card('dragon', 'Dragon', 'Published on the live portal.', 20, false)}
      ${card('fish', 'Fish', 'Published on the live portal.', 190, false)}
    </div>
    <p class="demo-hint">Games are static HTML5 builds. In production they're served from a private S3 bucket through CloudFront (OAC) and report scores through the SDK.</p>`;
  }

  function playerView() {
    if (game) {
      return `<div class="arc-player">
        <div class="arc-hud"><span>Score <strong data-score>${game.score}</strong></span><span>Time <strong data-time>${game.left}</strong>s</span></div>
        <div class="arc-field" data-field><button class="arc-target" data-hit aria-label="Target"></button></div>
      </div>`;
    }
    return `<div class="arc-player arc-over">
      <h4>Time's up! You scored ${lastScore}.</h4>
      <form class="arc-submit" autocomplete="off">
        <input name="name" maxlength="16" placeholder="Your name" aria-label="Your name" required>
        <button class="btn btn--primary btn--sm">Submit score</button>
        <button class="btn btn--ghost btn--sm" type="button" data-play="target-rush">Play again</button>
        <button class="btn btn--ghost btn--sm" type="button" data-back>Back to games</button>
      </form>
    </div>`;
  }

  function lbView() {
    const rows = [...lb].sort((a, b) => b.score - a.score).slice(0, 10);
    return `<h4 class="arc-h">Target Rush, top 10</h4>
      <ol class="arc-lb">${rows.map((r, i) => `<li><span class="arc-rank">${i + 1}</span><span>${esc(r.name)}</span><strong>${r.score}</strong></li>`).join('')}</ol>
      <p class="demo-hint">The server saves every score, then updates the player's personal best in the same database transaction with a row lock, so two submissions at once can't overwrite each other.</p>`;
  }

  function uploadView() {
    return `<div class="arc-upload">
      <p>Developers upload a game as a <code>.zip</code>. The server checks it before storing it as a new, immutable release:</p>
      <ul class="tf-sec">
        <li>Rejects <strong>Zip Slip</strong> paths: <code>../</code> and absolute paths</li>
        <li>Allows only whitelisted file extensions</li>
        <li>Requires <code>index.html</code> at the root</li>
        <li>Stops zip bombs: at most 2,000 files and 300 MB unpacked</li>
      </ul>
      <div class="arc-upload__actions">
        <button class="btn btn--ghost btn--sm" data-sample="clean">Try a clean sample</button>
        <button class="btn btn--ghost btn--sm" data-sample="slip">Try a Zip Slip attack</button>
        <button class="btn btn--ghost btn--sm" data-sample="type">Try a banned file type</button>
        <label class="btn btn--primary btn--sm">Upload your own .zip<input type="file" accept=".zip,application/zip" hidden data-file></label>
      </div>
      <div class="arc-result" aria-live="polite">${uploadResult}</div>
      ${releases.length ? `<h4 class="arc-h">Stored releases</h4><ul class="arc-rel">${releases.map((r) =>
        `<li><code>v${r.v}</code> ${esc(r.name)} <span class="muted small">${r.files} files · ${esc(r.at)}</span></li>`).join('')}</ul>` : ''}
      <p class="demo-hint">Your file is checked in your browser and never uploaded anywhere.</p>
    </div>`;
  }

  // ----- game -----
  function startGame() {
    stopGame();
    lastScore = null;
    game = { score: 0, left: GAME_SECONDS };
    render();
    moveTarget();
    game.tick = setInterval(() => {
      game.left -= 1;
      const t = root.querySelector('[data-time]'); if (t) t.textContent = game.left;
      if (game.left <= 0) { lastScore = game.score; stopGame(); render(); root.querySelector('.arc-submit input')?.focus(); }
    }, 1000);
  }
  function stopGame() { if (game?.tick) clearInterval(game.tick); game = null; }
  function moveTarget() {
    const field = root.querySelector('[data-field]');
    const t = root.querySelector('[data-hit]');
    if (!field || !t) return;
    const x = Math.random() * (field.clientWidth - 48);
    const y = Math.random() * (field.clientHeight - 48);
    t.style.transform = `translate(${x}px, ${y}px)`;
  }
  function hit() {
    if (!game) return;
    game.score += 1;
    root.querySelector('[data-score]').textContent = game.score;
    moveTarget();
  }
  function submitScore(name) {
    const clean = name.trim().slice(0, 16) || 'guest';
    const existing = lb.find((r) => r.name.toLowerCase() === clean.toLowerCase());
    if (existing) existing.score = Math.max(existing.score, lastScore);
    else lb.push({ name: clean, score: lastScore });
    save(LB_KEY, lb);
    logApi(`<span class="api-m api-m--POST">POST</span> /api/games/target-rush/scores <span class="api-s api-s--ok">201</span> <span class="muted">score=${lastScore}, best kept</span>`);
    lastScore = null;
    tab = 'leaderboard';
    render();
  }

  // ----- upload validator -----
  async function getZip() {
    const mod = await import('https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm');
    return mod.default;
  }

  async function sample(kind) {
    let JSZip;
    try { JSZip = await getZip(); } catch {
      uploadResult = '<div class="arc-verdict arc-verdict--err">The zip library could not be loaded. Check your connection and try again.</div>';
      return render();
    }
    const z = new JSZip();
    z.file('index.html', '<!doctype html><title>Sample</title><canvas></canvas><script src="game.js"></script>');
    z.file('game.js', 'console.log("hello arcade")');
    z.file('assets/sprite.png', 'PNG');
    if (kind === 'slip') z.file('../../../var/www/html/shell.html', 'sample');
    if (kind === 'type') z.file('assets/setup.exe', 'sample');
    const blob = await z.generateAsync({ type: 'blob' });
    return validate(blob, `${kind}-sample.zip`);
  }

  async function validate(blob, name) {
    uploadResult = '<p class="muted">Checking…</p>';
    render();
    try {
      const JSZip = await getZip();
      const zip = await JSZip.loadAsync(blob);
      // Like the server, stop at the first violation.
      let error = null;
      let files = 0;
      let unpacked = 0;
      let hasIndex = false;
      for (const f of Object.values(zip.files)) {
        if (f.dir) continue;
        const raw = f.unsafeOriginalName || f.name; // JSZip cleans names, so check the original
        const path = raw.replace(/\\/g, '/');
        if (path.startsWith('/') || path.split('/').includes('..')) {
          error = `Security violation: archive contains illegal path traversal in '${raw}'.`;
          break;
        }
        if (raw === 'index.html') hasIndex = true;
        const ext = path.includes('.') ? path.split('.').pop().toLowerCase() : '';
        if (!ALLOWED.includes(ext)) {
          error = `Prohibited file type detected: '${raw}'. Only static game assets are permitted.`;
          break;
        }
        files += 1;
        unpacked += f._data?.uncompressedSize || 0;
        if (files > MAX_FILES || unpacked > 300 * 1024 * 1024) {
          error = 'The archive is too large once unpacked, or contains too many files.';
          break;
        }
      }
      if (!error && !hasIndex) error = "Invalid game bundle: 'index.html' must be present at the root of the archive.";

      if (error) {
        uploadResult = `<div class="arc-verdict arc-verdict--err"><strong>422 Rejected:</strong> ${esc(name)}<br>${esc(error)}</div>`;
        logApi(`<span class="api-m api-m--POST">POST</span> /api/developer/games/target-rush/upload <span class="api-s api-s--err">422</span> <span class="muted">nothing stored</span>`);
      } else {
        const v = (releases[0]?.v || 0) + 1;
        releases.unshift({ v, name, files, at: new Date().toLocaleTimeString() });
        releases = releases.slice(0, 5);
        save(REL_KEY, releases);
        uploadResult = `<div class="arc-verdict arc-verdict--ok"><strong>201 Accepted:</strong> ${esc(name)} stored as release <code>v${v}</code> (${files} files). Earlier releases are never overwritten.</div>`;
        logApi(`<span class="api-m api-m--POST">POST</span> /api/developer/games/target-rush/upload <span class="api-s api-s--ok">201</span> <span class="muted">v${v} → games/target-rush/v${v}/ in S3</span>`);
      }
    } catch (err) {
      uploadResult = `<div class="arc-verdict arc-verdict--err"><strong>Could not read the archive.</strong> ${esc(err.message || 'Not a valid zip file, or the validator library failed to load.')}</div>`;
    }
    render();
  }

  // ----- events -----
  const onClick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.tab) { stopGame(); lastScore = null; tab = b.dataset.tab; render(); }
    else if (b.dataset.play) startGame();
    else if ('hit' in b.dataset) hit();
    else if ('back' in b.dataset) { lastScore = null; render(); }
    else if (b.dataset.sample) sample(b.dataset.sample);
  };
  const onSubmit = (e) => {
    if (!e.target.matches('.arc-submit')) return;
    e.preventDefault();
    submitScore(new FormData(e.target).get('name'));
  };
  const onChange = (e) => {
    if (!e.target.matches('[data-file]')) return;
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 50 * 1024 * 1024) { uploadResult = '<div class="arc-verdict arc-verdict--err">File is over the 50 MB demo limit.</div>'; render(); return; }
    validate(f, f.name);
  };
  root.addEventListener('click', onClick);
  root.addEventListener('submit', onSubmit);
  root.addEventListener('change', onChange);
  render();

  return () => {
    stopGame();
    root.removeEventListener('click', onClick);
    root.removeEventListener('submit', onSubmit);
    root.removeEventListener('change', onChange);
  };
}
