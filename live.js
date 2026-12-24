// The people of the yard, live on the web page: the same minds.js as at home, thinking through the Claude API with the key from the lock.
// What each of them remembers stays in this browser (localStorage, "davai.mind:").
{
  const SMART = 'claude-opus-5-6'; const QUICK = 'claude-sonnet-5-6'; const LATIN = { á: 'а\u0301', é: 'е\u0301', ó: 'о\u0301', ý: 'у\u0301', Á: 'А\u0301', É: 'Е\u0301', Ó: 'О\u0301' };
  const cyr = (s) => s.replace(/(?<=[а-яё\u0301])[áéóýÁÉÓ]|[áéóýÁÉÓ](?=[а-яё])/gi, (c) => LATIN[c] || c); const pickJson = (s) => JSON.parse(cyr((/\{[\s\S]*\}/.exec(s) || ['{}'])[0]));
  const say = (e) => { const A = window.Anthropic; if (e instanceof A.AuthenticationError || e instanceof A.PermissionDeniedError) return 'The key was turned down.'; if (e instanceof A.RateLimitError) return 'Too many people talking at once. Try again in a minute.'; if (/credit balance|usage limits/i.test(e.message)) return 'The key has run out of money for now.'; if (e instanceof A.APIConnectionError) return 'No connection.'; if (e instanceof A.APIError) return 'Claude is not answering right now.'; return e.message; };
  /** people + key -> talk, between, saw, as on the computer at home */
  window.LIVE = ({ key, people, base }, items, level, seeds) => {
    const api = new window.Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, timeout: 45000, maxRetries: 1, ...(base && { baseURL: base }) }); const K = 'davai.mind:';
    const fs = { mkdirSync() {}, appendFileSync() {}, renameSync: (a, b) => { const v = localStorage.getItem(K + a); if (v !== null) { localStorage.setItem(K + b, v); localStorage.removeItem(K + a); } }, writeFileSync: (f, v) => { try { localStorage.setItem(K + f, v); } catch { /* storage is off or full */ } }, readFileSync: (f) => { if (f.endsWith('people.json')) return JSON.stringify({ people }); const v = localStorage.getItem(K + f); if (v === null) throw new Error('new'); return v; } };
    const ask = async (system, text, model, onText) => {
      const s = api.beta.messages.stream({ model, max_tokens: 8000, system, messages: [{ role: 'user', content: text }], output_config: { effort: 'low' }, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
      if (onText) { let all = ''; s.on('text', (d) => { all += d; onText(all); }); }
      let m; try { m = await s.finalMessage(); } catch (e) { throw new Error(say(e)); }
      if (m.stop_reason === 'refusal') throw new Error('They would rather not talk about that.'); if (m.stop_reason === 'max_tokens') throw new Error('They lost the thread. Say it again.');
      return pickJson(m.content.filter((b) => b.type === 'text').map((b) => b.text).join(''));
    };
    const yard = window.MINDS((n) => (n === 'node:fs' ? fs : { join: (...a) => a.join('/') }))({ root: '', data: 'data', ask, fix: cyr, items: () => items, level, smart: SMART, quick: QUICK });
    const guests = window.EXTRAS((n) => (n === 'node:fs' ? { readFileSync: () => JSON.stringify(seeds) } : { join: (...a) => a.join('/') }))({ root: '', items: () => items, level, lang: 'Russian', stress: '; combining acute accent (U+0301) on the stressed vowel of each word with more than one syllable', fix: cyr, ask: (system, text, onText) => ask(system, text, SMART, onText) });
    const str = (x, n) => String(x || '').slice(0, n); const ids = new Set(items.map((i) => i.id)); const list = (a) => (Array.isArray(a) ? a.filter((x) => ids.has(x)) : []).join(', ');
    const read = (b) => { const s = b.state || {}; return { near: (Array.isArray(b.near) ? b.near : []).filter(yard.has), st: { money: Number(s.money) || 0, card: Number(s.card) || 0, bag: list(s.bag), order: list(s.order), gun: !!s.gun, at: str(s.at, 200), near: str(s.near, 300) } }; };
    return {
      saw: (b) => yard.saw(read(b).near, str(b.text, 200)),
      talk: (b, early) => { const { near, st } = read(b); if (b.extra && typeof b.extra === 'object') return guests.talk(b.extra, str(b.text, 500), st, (Array.isArray(b.like) ? b.like : []).slice(0, 4).map((x) => str(x, 80)), early); return yard.talk(b.who, str(b.text, 500), st, near, str(b.cue, 500), (Array.isArray(b.like) ? b.like : []).slice(0, 4).map((x) => str(x, 80)), early); },
      between: (b) => { const { near, st } = read(b); return yard.between(b.who, b.other, st, near, { about: str(b.about, 400), line: Number(b.line) || 0, last: Math.min(7, Number(b.last) || 5) }); },
    };
  };
}
