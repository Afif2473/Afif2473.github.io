// Stands in for the portal's Laravel API. The app itself (assets/app.js) is the real front end:
// its axios client sends every request here instead of to a server. Nothing leaves the browser,
// and everything resets when the demo is reopened.
(() => {
  // Same whitelist and limits as ProcessGameZipUploadAction and config/games.php
  const ALLOWED = ['html', 'htm', 'js', 'mjs', 'css', 'json', 'wasm', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'ico',
    'mp3', 'ogg', 'wav', 'aac', 'm4a', 'glb', 'gltf', 'bin', 'woff', 'woff2', 'ttf', 'otf', 'txt', 'xml', 'map'];
  const MAX_FILES = 2000;
  const MAX_UNPACKED = 300 * 1024 * 1024;
  const MAX_DEMO_ZIP = 50 * 1024 * 1024; // the demo checks the zip in memory

  sessionStorage.removeItem('game_portal_token'); // start signed out
  const url = (path) => new URL(path, document.baseURI).href;
  const games = window.ARCADE_GAMES.map((g) => ({
    ...g,
    thumbnail_url: url(g.thumbnail_url),
    active_version: { ...g.active_version, launch_url: url(g.active_version.launch_url) },
  }));
  const saves = {};
  let user = null;

  // ---------- Activity panel ----------
  const log = [];
  function record(method, path, status, note = '') {
    log.unshift({ method, path, status, note });
    log.length = Math.min(log.length, 30);
    send();
  }
  function send() {
    if (parent !== window) parent.postMessage({ source: 'arcade', log, user: user && { username: user.username, role: user.role } }, location.origin);
  }

  // ---------- Helpers ----------
  const ok = (data, note, status = 200) => ({ status, data, note });
  const fail = (status, message, errors) => ({ status, data: { message, ...(errors && { errors }) }, note: message });
  const invalid = (field, message) => fail(422, message, { [field]: [message] });
  const find = (slug) => games.find((g) => g.slug === slug);
  const publicGame = ({ leaderboard, ...g }) => g;
  const signIn = (username, role) => {
    user = { id: 1000, username, role, avatar_path: null };
    return { token: 'offline-demo', user };
  };

  // ---------- Zip checks. Like the server, stop at the first violation. ----------
  let zipLib;
  const getZip = () => (zipLib ??= import('https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm').then((m) => m.default)
    .catch((err) => { zipLib = null; throw err; }));

  async function checkZip(blob) {
    if (blob.size > MAX_DEMO_ZIP) return 'File is over the 50 MB limit of this demo.';
    let JSZip;
    try { JSZip = await getZip(); } catch { return 'The zip library could not be loaded. Check your connection and try again.'; }
    let zip;
    try { zip = await JSZip.loadAsync(blob); } catch { return 'The file is not a valid zip archive.'; }
    let files = 0;
    let unpacked = 0;
    let hasIndex = false;
    for (const f of Object.values(zip.files)) {
      if (f.dir) continue;
      const raw = f.unsafeOriginalName || f.name; // JSZip cleans names, so check the original
      const path = raw.replace(/\\/g, '/');
      if (path.startsWith('/') || path.split('/').includes('..')) return `Security violation: archive contains illegal path traversal in '${raw}'.`;
      if (raw === 'index.html') hasIndex = true;
      const ext = path.includes('.') ? path.split('.').pop().toLowerCase() : '';
      if (!ALLOWED.includes(ext)) return `Prohibited file type detected: '${raw}'. Only static game assets are permitted.`;
      files += 1;
      unpacked += f._data?.uncompressedSize || 0;
      if (files > MAX_FILES || unpacked > MAX_UNPACKED) return 'The archive is too large once unpacked, or contains too many files.';
    }
    return hasIndex ? null : "Invalid game bundle: 'index.html' must be present at the root of the archive.";
  }

  async function sampleZip(kind) {
    const z = new (await getZip())();
    z.file('index.html', '<!doctype html><title>Sample</title><canvas></canvas><script src="game.js"></script>');
    z.file('game.js', 'console.log("hello arcade")');
    if (kind === 'slip') z.file('../../../var/www/html/shell.html', 'sample');
    if (kind === 'type') z.file('assets/setup.exe', 'sample');
    return z.generateAsync({ type: 'blob' });
  }

  // ---------- Routes ----------
  const needUser = (fn) => (...args) => (user ? fn(...args) : fail(401, 'Unauthenticated.'));
  const needDev = (fn) => needUser((...args) => (user.role === 'developer' ? fn(...args) : fail(403, 'This action is unauthorized.')));
  const needGame = (fn) => (slug, ...args) => { const g = find(slug); return g ? fn(g, ...args) : fail(404, 'Game not found.'); };

  function saveGame(form, game) {
    const slug = String(form.slug || '');
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return invalid('slug', 'The slug may only contain lowercase letters, numbers and dashes.');
    if (games.some((g) => g.slug === slug && g !== game)) return invalid('slug', 'The slug has already been taken.');
    const target = game || { id: Date.now(), status: 'draft', description: null, thumbnail_url: null, active_version: null, leaderboard: [], developer: { id: user.id, username: user.username } };
    for (const k of ['title', 'slug', 'short_description', 'category', 'aspect_ratio']) target[k] = form[k];
    if (form.thumbnail instanceof File) target.thumbnail_url = URL.createObjectURL(form.thumbnail);
    if (!game) games.unshift(target);
    return ok(publicGame(target), game ? 'Game updated' : 'Stored as a draft', game ? 200 : 201);
  }

  const routes = [
    ['GET', /^\/user$/, needUser(() => ok(user))],
    ['POST', /^\/auth\/login$/, (b) => ok(signIn(String(b.login).split('@')[0] || 'guest', 'developer'), 'Any login works here. Real server: Sanctum token')],
    ['POST', /^\/auth\/register$/, (b) => ok(signIn(b.username, b.role), `Role: ${b.role}`, 201)],
    ['POST', /^\/auth\/logout$/, () => { user = null; return ok({ message: 'Logged out.' }); }],
    ['POST', /^\/auth\/forgot-password$/, () => ok({ message: 'No email is sent in the offline demo.' })],

    ['GET', /^\/games$/, () => ok({ data: games.filter((g) => g.status === 'published').map(publicGame) })],
    ['GET', /^\/games\/([^/]+)$/, needGame((g) => ok(publicGame(g)))],
    ['GET', /^\/games\/([^/]+)\/leaderboard$/, needGame((g) => ok({ data: g.leaderboard.slice(0, 10) }))],
    ['POST', /^\/games\/([^/]+)\/scores$/, needUser(needGame((g, b) => {
      let row = g.leaderboard.find((r) => r.user.id === user.id);
      const isNewBest = !row || b.score > row.best_score;
      if (!row) g.leaderboard.push(row = { user: { id: user.id, username: user.username }, best_score: b.score });
      if (isNewBest) row.best_score = b.score;
      g.leaderboard.sort((x, y) => y.best_score - x.best_score);
      return ok({ score: b.score, personal_best: row.best_score, rank: g.leaderboard.indexOf(row) + 1, is_new_best: isNewBest },
        'Saves the score and updates the personal best in one transaction with a row lock', 201);
    }))],
    ['POST', /^\/games\/([^/]+)\/saves$/, needUser(needGame((g, b) => {
      const key = `${g.slug}/${b.slot ?? 0}`;
      const old = saves[key];
      if (old && b.revision !== undefined && b.revision !== old.revision) return fail(409, 'Save state revision out of date.');
      saves[key] = { slot: b.slot ?? 0, data: b.data, revision: (old?.revision || 0) + 1, updated_at: new Date().toISOString() };
      return ok(saves[key], `Revision ${saves[key].revision}`);
    }))],
    ['GET', /^\/games\/([^/]+)\/saves\/(\d+)$/, needUser(needGame((g, slot) => (saves[`${g.slug}/${slot}`] ? ok(saves[`${g.slug}/${slot}`]) : fail(404, 'No save in this slot.'))))],

    ['GET', /^\/developer\/games$/, needDev(() => ok({ data: games.map(publicGame) }))],
    ['POST', /^\/developer\/games$/, needDev((b) => saveGame(b))],
    ['PATCH', /^\/developer\/games\/([^/]+)$/, needDev(needGame((g, b) => {
      if (b.title !== undefined) return saveGame(b, g);
      g.status = b.status;
      return ok(publicGame(g), `Status: ${b.status}`);
    }))],
    ['POST', /^\/developer\/games\/([^/]+)\/upload$/, needDev(needGame(async (g, b) => {
      const error = await checkZip(b.bundle);
      if (error) return invalid('bundle', error);
      const version = (g.active_version?.version || 0) + 1;
      g.active_version = { version, launch_url: url('uploaded.html') };
      return ok({ message: `Version ${version} uploaded successfully.` }, `Stored as games/${g.slug}/v${version}/. Earlier releases are never overwritten`, 201);
    }))],
  ];

  function parseBody(data) {
    if (data instanceof FormData) return Object.fromEntries(data);
    if (typeof data === 'string' && data) return JSON.parse(data);
    return data || {};
  }

  // An axios adapter: gets the request config, returns the response or rejects like axios does.
  window.arcadeApi = async (config) => {
    const body = parseBody(config.data);
    const method = String(body._method || config.method).toUpperCase();
    const path = config.url;
    let result = fail(404, 'Not found.');
    for (const [m, pattern, handler] of routes) {
      const match = m === method && path.match(pattern);
      if (match) { result = await handler(...match.slice(1), body); break; }
    }
    record(method, `/api${path}`, result.status, result.note);
    const response = { data: structuredClone(result.data), status: result.status, statusText: '', headers: {}, config, request: null };
    if (result.status < 400) return response;
    throw Object.assign(new Error(`Request failed with status code ${result.status}`), { config, response, isAxiosError: true });
  };

  // ---------- Buttons in the activity panel ----------
  window.addEventListener('message', async (e) => {
    if (e.source !== parent || e.origin !== location.origin || e.data?.cmd !== 'sample') return;
    const path = '/api/developer/games/sample/upload';
    try {
      const error = await checkZip(await sampleZip(e.data.kind));
      record('POST', path, error ? 422 : 201, error || 'Passed every check and stored as a new release');
    } catch {
      record('POST', path, 'error', 'The zip library could not be loaded. Check your connection and try again.');
    }
  });
  send();
})();
