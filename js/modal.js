// Opens each project demo in a <dialog>. Demo modules are loaded only when first opened.
// Each module in ./demos/ exports: meta { title, badge? } and mount(container) => cleanup function.

const loaders = {
  cloud: () => import('./demos/cloud.js'),
  arcade: () => import('./demos/arcade.js'),
  'book-rental': () => import('./demos/book-rental.js'),
  terraform: () => import('./demos/terraform.js'),
};

export function initDemoModal() {
  const dialog = document.getElementById('demo-modal');
  const title = document.getElementById('demo-title');
  const badge = document.getElementById('demo-badge');
  const body = document.getElementById('demo-body');
  const closeBtn = document.getElementById('demo-close');
  let cleanup = null;
  let trigger = null;

  async function open(name, btn) {
    const load = loaders[name];
    if (!load) return;
    trigger = btn;
    body.innerHTML = '<div class="demo-loading">Loading demo…</div>';
    title.textContent = 'Loading…';
    badge.hidden = true;
    document.body.style.overflow = 'hidden';
    dialog.showModal();

    try {
      const mod = await load();
      if (!dialog.open) return; // closed while loading
      title.textContent = mod.meta.title;
      badge.hidden = !mod.meta.badge;
      badge.textContent = mod.meta.badge || '';
      body.innerHTML = '';
      cleanup = mod.mount(body) || null;
    } catch (err) {
      console.error(err);
      body.innerHTML = '<div class="demo-loading">This demo failed to load. Please refresh the page and try again.</div>';
    }
  }

  function close() {
    if (dialog.open) dialog.close();
  }

  dialog.addEventListener('close', () => {
    if (typeof cleanup === 'function') cleanup();
    cleanup = null;
    body.innerHTML = '';
    document.body.style.overflow = '';
    trigger?.focus();
  });

  // Click on the backdrop (outside the dialog box) closes it.
  dialog.addEventListener('mousedown', (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) close();
  });
  closeBtn.addEventListener('click', close);

  document.querySelectorAll('[data-demo]').forEach((btn) => {
    btn.addEventListener('click', () => open(btn.dataset.demo, btn));
  });
}
