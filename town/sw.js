// Lets the game's page use several processor cores to understand speech. It adds two headers to pages and workers, and stores nothing.
addEventListener('install', () => skipWaiting()); addEventListener('activate', (e) => e.waitUntil(clients.claim()));
addEventListener('fetch', (e) => {
  const q = e.request; if (new URL(q.url).origin !== location.origin || !(q.mode === 'navigate' || /worker/.test(q.destination))) return;
  e.respondWith(fetch(q).then((r) => { if (r.type === 'opaqueredirect' || !r.ok) return r; const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); }));
});
