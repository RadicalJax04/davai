// The lessons without the computer behind them (a plain web page). Your progress stays in this browser.
// No voice check, no photo check and no live Dasha here: you judge your own speaking and writing.
window.WEB = true;
{
  const real = window.fetch.bind(window); const KEY = 'davai.progress'; const reply = (x, status = 200) => Promise.resolve(new Response(JSON.stringify(x), { status, headers: { 'Content-Type': 'application/json' } }));
  window.fetch = (to, o = {}) => {
    const p = String(to?.url || to); if (!p.startsWith('/api/')) return real(to, o);
    return (window.OPEN || Promise.resolve(null)).then(() => home(p, o)); // nothing before the site is unlocked
  };
  const home = (p, o) => {
    if (p === '/api/modules') return real(new URL('modules.json', window.BASE || document.baseURI));
    if (p === '/api/sim') return real(new URL('sim.json', window.BASE || document.baseURI));
    if (p === '/api/sim/extras') return real(new URL('town/extras.json', window.BASE || document.baseURI)); // also for the videos: the shops are only built with it
    if (p === '/api/progress') { if (o.method === 'POST') { try { localStorage[KEY] = window.ACCOUNT ? JSON.stringify(window.ACCOUNT.progress(JSON.parse(localStorage[KEY] || '{}'), JSON.parse(o.body))) : o.body; } /* another device's lessons may have arrived meanwhile */ catch { /* storage is off */ } return reply({}); } let had = {}; try { had = JSON.parse(localStorage[KEY] || '{}'); } catch { /* start again */ } return reply(had); }
    if (window.GAME && window.GAME[p.split('?')[0]]) return window.GAME[p.split('?')[0]](o, reply, real);
    return reply({}, p === '/api/heard' ? 200 : 503);
  };
}
