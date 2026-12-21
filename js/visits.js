import { CONFIG } from './config.js';

const SESSION_KEY = 'portfolio-visit-counted';

export async function initVisitCounter() {
    const out = document.getElementById('visit-count');
    if (!out) return;

    let counted = false;
    try { counted = sessionStorage.getItem(SESSION_KEY) === '1'; } catch { /* storage blocked */ }

    try {
        const res = await fetch(CONFIG.visitsApi[location.hostname] || '/api/visits', { method: counted ? 'GET' : 'POST' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const { count } = await res.json();
        out.textContent = Number(count).toLocaleString();
        out.closest('[data-visits]').hidden = false;
        try { sessionStorage.setItem(SESSION_KEY, '1'); } catch { /* storage blocked */ }
    } catch {
        // API not reachable, for example on the local dev server: leave the counter hidden.
    }
}