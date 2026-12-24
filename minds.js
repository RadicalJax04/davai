window.MINDS = (require) => { const module = {}; const setInterval = (f, t) => { window.setInterval(f, t); return { unref() {} }; };
'use strict';
// The people in the sim. Each one has a personality (spoilers/people.json) and a memory of their own in data/minds/<id>.json:
//   recent   the last things they said or heard        memories  what they chose to keep, in their own words
//   trust    how they feel about the user, -5 to 5     pending   lines not yet thought over
// Nobody can see into anybody else: a prompt only ever holds that person's own memory.
const fs = require('node:fs');
const path = require('node:path');

module.exports = function minds({ root, data, ask, fix = (s) => s, items, level, smart, quick }) {
  const DIR = path.join(data, 'minds'); fs.mkdirSync(DIR, { recursive: true });
  const { people } = JSON.parse(fs.readFileSync(path.join(root, 'spoilers/people.json'), 'utf8'));
  const has = (id) => typeof id === 'string' && Object.hasOwn(people, id);
  const plain = (s) => String(s || '').replace(/\u0301/g, '');
  const store = {};
  const mind = (id) => (store[id] ||= { trust: 0, mood: '', memories: [], recent: [], pending: 0, ...(() => { try { return JSON.parse(fs.readFileSync(path.join(DIR, id + '.json'), 'utf8')); } catch { return {}; } })() });
  const save = (id) => { const f = path.join(DIR, id + '.json'); fs.writeFileSync(f + '.tmp', JSON.stringify(mind(id), null, 1)); fs.renameSync(f + '.tmp', f); };
  const nameOf = (id) => (id === 'user' ? 'The user (the new foreign neighbour)' : people[id]?.name || id);
  const ago = (t) => { const m = (Date.now() - t) / 60000; return m < 3 ? 'just now' : m < 60 ? `${Math.round(m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
  const touched = {};
  function hear(id, who, text, note = '') { const m = mind(id); m.recent.push({ at: Date.now(), who, text: plain(text).slice(0, 400), ...(note && { note }) }); if (m.recent.length > 60) m.recent.splice(0, m.recent.length - 60); m.pending++; touched[id] = Date.now(); save(id); }
  function keep(id, text) { const m = mind(id); const t = String(text).trim().slice(0, 240); if (t && !m.memories.some((x) => x.text === t)) { m.memories.push({ at: Date.now(), text: t }); save(id); } }

  // At most three calls at once, so a busy yard cannot swamp the computer.
  let running = 0; const queue = [];
  const limited = (f, first) => new Promise((ok, no) => { const go = () => { running++; f().then(ok, no).finally(() => { running--; queue.shift()?.(); }); }; if (running < 3) go(); else if (first) queue.unshift(go); else queue.push(go); });

  const PLACES = { home: "the user's flat", shop: "Galya's grocery", cafe: 'the coffee shop', kiosk: 'the shawarma stand', garages: 'the garages', bench: "Misha's bench", nina: "Baba Nina's bench by the house", chess: 'the chess table', music: 'the corner where Kostya plays', stop: 'the bus stop' };
  const fixed = new Set(['ilyich', 'zoya', 'fedya', 'galya', 'lyosha', 'rustam']);
  function who(id, st, to) {
    const p = people[id]; const m = mind(id); const now = new Date(); const sells = items().filter((i) => i.seller === id);
    return `You are ${p.name}, ${p.job}, ${p.place || 'in a snowy courtyard of panel blocks in Moscow'}. This is a game, but to you it is simply your life. Never step out of it.
WHO YOU ARE: ${p.full}
HOW YOU TALK: real spoken Russian, never textbook lines. ${p.style}
WHAT YOU WANT: ${p.wants}
PEOPLE YOU KNOW: ${Object.entries(p.knows).map(([k, v]) => `${people[k].name} (${people[k].job}): ${v}`).join('; ')}. Others around: ${Object.keys(people).filter((k) => k !== id && !p.knows[k]).map((k) => `${people[k].name}, ${people[k].job}`).join('; ')}.
THE USER: a foreigner who recently moved into the flat by the yard and is learning Russian. When anyone talks about the new neighbour or the foreigner, they mean the user, so connect it when you meet them. You know only what is in your memory about them. Until you know whether they are a man or a woman, say "they" in the English.
YOUR MEMORY: ${m.memories.length ? m.memories.map((x) => `- ${x.text} (${ago(x.at)})`).join('\n') : 'Nothing about the user yet: you have not met.'}
HOW YOU FEEL ABOUT THE USER: ${m.trust} on a scale from -5 (cannot stand them) to 5 (close friend).${m.mood ? ` Your mood: ${m.mood}.` : ''}
NOW: ${now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}, ${now.toTimeString().slice(0, 5)}. You are at ${st.at || 'the yard'}. Close by: ${st.near || 'nobody else'}.${to === 'user' || id === 'dasha' ? ` The user has ${st.money} roubles and carries [${st.bag}].` : ''}${st.gun ? ' The user is holding a pistol in plain sight.' : ''}
${sells.length ? `YOU SELL (roubles): ${sells.map((i) => `${i.id} = ${plain(i.ru)} ${i.price}`).join(', ')}. Nothing else. The user has ordered but not paid for: [${st.order}].` : ''}
THINK FIRST ("thought", private, one short sentence): what did they really mean, what do you remember that matters here, what do you want out of this? Then answer like that person would. Use what you remember when it fits; ask about things they told you; have opinions, disagree, joke, change the subject, be busy. Do not end every line with a question. Never invent that something happened with the user if it is not in your memory. Things you would keep private, keep private until you trust the person; let them slip bit by bit.`;
  }
  const JSONLINE = (id) => `Reply with JSON only:
{"heard":"<what the user most likely said, in the language they used, correct spelling; empty if they said nothing>","thought":"","ru":"<what you say; combining acute accent (U+0301) on the stressed vowel of each word with more than one syllable>","en":"<natural English>","tip":"","remember":["<only if something new is worth keeping for weeks: a name, a promise, a plan, a secret, how they treated you; English, first person, one short sentence>"],"trust":<-1, 0 or 1: did this change how you feel about the user>,"mood":"<one or two words>","go":<${fixed.has(id) ? 'null' : `where you now walk off to, one of ${Object.keys(PLACES).join('|')}, or null`}>,"follow":<true if you agree to come along with the user, false if you stop or they ask you to wait, else null>,"add":[],"remove":[],"paid":false,"ask":null}`;
  const talkRules = (id) => id === 'dasha' ? `You also coach. The user is an adult beginner (${level()}) and may speak English or Russian to you. When they ask for help with any situation, real or made up, run it one step per reply: name the situation, give one line to say, have them say it, correct only what matters, play the other person, then send them off to do it for real if it can be done here. Never dump a list of phrases. "ru" is one or two very short lines; "tip" is your coaching in English, at most two short sentences, or empty.
You can go and talk to anybody for the user. If they ask you to ask, tell or find out something from someone, agree in one short line and set "ask": {"who":"<${Object.keys(people).filter((k) => k !== 'dasha').join('|')}>","about":"<in English: what to find out or pass on, with the user's own reasons>"}. Otherwise "ask" is null.`
    : `The user is a beginner (${level()}), so to them you use one or two very short lines of simple words, still in your own voice. If they speak English you do not understand; coax the Russian word out of them. "tip" (English): the corrected Russian and why, only for a real grammar or word mistake, never for pronunciation or odd recognition, else empty.${items().some((i) => i.seller === id) ? ' "add" = ids they just ordered, "remove" = ids they cancelled, "paid" = true only when they have just agreed to pay for what they ordered.' : ''}`;
  const recent = (id) => mind(id).recent.slice(-26).map((r) => `[${ago(r.at)}] ${r.who === id ? 'You' : nameOf(r.who)}${r.note ? ` (${r.note})` : ''}: ${r.text}`).join('\n') || '(nothing yet)';
  function settle(id, j) { const m = mind(id); if (Array.isArray(j.remember)) j.remember.slice(0, 3).forEach((x) => keep(id, x)); m.trust = Math.max(-5, Math.min(5, m.trust + (Math.sign(Number(j.trust)) || 0) * 0.5)); if (j.mood) m.mood = String(j.mood).slice(0, 40); save(id); }
  const clean = (id, j) => ({ ru: String(j.ru || ''), en: String(j.en || ''), tip: String(j.tip || ''), go: !fixed.has(id) && Object.hasOwn(PLACES, String(j.go)) ? j.go : null, follow: typeof j.follow === 'boolean' && !fixed.has(id) ? j.follow : null });

  /** The user says something to somebody (or walks up: text empty). near = ids who can hear it. */
  async function talk(id, text, st, near = [], cue = '', like = [], early = null) {
    let sent = false; const watch = early && ((s) => { if (sent) return; const x = /"ru"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(s); if (!x) return; let ru = ''; try { ru = fix(JSON.parse(x[1])); } catch { return; } if (ru) { sent = true; early(ru); } });
    const crowd = near.filter((x) => has(x) && x !== id);
    const j = await limited(() => ask(`${who(id, st, 'user')}\n\n${talkRules(id)}\n${JSONLINE(id)}`, `What you have recently said and heard:\n${recent(id)}\n\n${(text ? `The user now says to you: ${text}\n${like.length ? `That is speech recognition of a thick beginner accent and may be badly garbled. By sound alone it could also be: ${like.join(' / ')}. ` : ''}Work out from the sound and the situation what they most likely meant, put that in "heard", and answer that. Only if you truly cannot tell, react like a person who did not catch it.\n` : '') + cue || (text ? 'Answer the user.' : 'The user has just come up to you and has not said anything yet. Say something, the way you would given what you remember.')}`, smart, watch), true);
    if (!j.ru) throw new Error('no answer'); const meant = text ? String(j.heard || text).slice(0, 300) : ''; if (text) { hear(id, 'user', meant, 'to you'); crowd.forEach((x) => hear(x, 'user', meant, `to ${nameOf(id)}`)); } hear(id, id, j.ru, 'to the user'); crowd.forEach((x) => hear(x, id, j.ru, 'to the user')); settle(id, j);
    const mine = new Set(items().filter((i) => i.seller === id).map((i) => i.id)); const pick = (a) => (Array.isArray(a) ? a.filter((x) => mine.has(x)) : []);
    const task = id === 'dasha' && j.ask && has(j.ask.who) && j.ask.who !== 'dasha' ? { who: j.ask.who, about: String(j.ask.about || '').slice(0, 400) } : null;
    return { ...clean(id, j), heard: meant, add: pick(j.add), remove: pick(j.remove), paid: mine.size > 0 && j.paid === true, ask: task };
  }
  /** One line from `id` to `other`, two people of the yard talking to each other. */
  async function between(id, other, st, near = [], { about = '', line = 0, last = 5 } = {}) {
    const opening = about ? `You have come to ${nameOf(other)} on an errand for the user: ${about}` : `You and ${nameOf(other)} have just run into each other.`;
    const cue = line === 0 ? `${opening} Speak first.` : `You are talking with ${nameOf(other)}.${about && id === 'dasha' ? ` Your errand for the user: ${about}` : ''} Answer them.`;
    const j = await limited(() => ask(`${who(id, st, other)}\n\nYou are talking to ${nameOf(other)}, not to the user. One short line, natural and in character, in words a learner could follow by listening. Talk about your own lives: news, plans, old quarrels, favours, other people, sometimes the user. "tip" stays empty.\n${JSONLINE(id).replace('"ask":null', '"done":<true if this line ends the conversation>')}`, `What you have recently said and heard:\n${recent(id)}\n\n${cue}${line >= last - 1 ? ' Round it off now.' : ''}`, about ? smart : quick), !!about);
    if (!j.ru) throw new Error('no answer'); hear(id, id, j.ru, `to ${nameOf(other)}`); hear(other, id, j.ru, 'to you'); near.filter((x) => has(x) && x !== id && x !== other).forEach((x) => hear(x, id, j.ru, `to ${nameOf(other)}, overheard`)); settle(id, { ...j, trust: 0 });
    return { ...clean(id, j), done: j.done === true || line >= last };
  }
  /** Something everybody close by saw. */
  const saw = (ids, text) => ids.filter(has).forEach((id) => hear(id, 'user', text, 'you saw this'));

  /** When it has been quiet for a while, a person thinks over what happened and rewrites their memory. */
  async function reflect(id) {
    const m = mind(id); const n = m.pending; const fresh = m.recent.slice(-n).map((r) => `${r.who === id ? 'You' : nameOf(r.who)}${r.note ? ` (${r.note})` : ''}: ${r.text}`).join('\n'); m.pending = 0;
    const p = people[id];
    try {
      const old = m.memories.slice(); const j = await limited(() => ask(`You keep the long-term memory of ${p.name}, ${p.job}. ${p.full}
Rewrite the memory list after the latest events. English, first person, one short sentence each, most important first. Keep: names, promises and whether they were kept, plans, secrets and who told them, what the user likes and does and how their Russian is coming along, gossip and its source, opinions that changed. Merge duplicates and correct what turned out wrong. Drop small talk. Only what is in the old list or the events; invent nothing. Usually under 30 items.
Reply with JSON only: {"memories":[{"text":"","from":<number of the old item it continues, or null>}]}`, `OLD LIST:\n${old.map((x, i) => `${i}. ${x.text}`).join('\n') || '(empty)'}\n\nLATEST EVENTS:\n${fresh}`, quick));
      if (!Array.isArray(j.memories) || (!j.memories.length && old.length)) throw new Error('empty memory');
      const list = j.memories.map((x) => ({ at: old[x?.from]?.at || Date.now(), text: String(x?.text || '').slice(0, 240) })).filter((x) => x.text);
      const during = m.memories.filter((x) => !old.includes(x)); // kept while this was being thought over
      fs.appendFileSync(path.join(DIR, id + '.history.jsonl'), JSON.stringify({ at: Date.now(), was: old }) + '\n'); m.memories = [...list, ...during]; save(id); return true;
    } catch (e) { m.pending += n; touched[id] = Date.now() + 240000; save(id); console.error('memory of', id, e.message); return false; }
  }
  const timer = setInterval(() => { for (const id of Object.keys(people)) { const m = mind(id); if (m.pending >= 4 && Date.now() - (touched[id] || 0) > 60000) { touched[id] = Date.now(); reflect(id); } } }, 15000); timer.unref();
  const voices = () => Object.fromEntries(Object.entries(people).map(([k, v]) => [k === 'dasha' ? 'fairy' : k, v.voice]));
  const names = () => Object.fromEntries(Object.entries(people).map(([k, v]) => [k, v.name]));
  /** what the user has just been told, by Dasha and by whoever they are talking to: it tells the listener what words to expect */
  const told = (id) => [...new Set(['dasha', id])].filter(has).map((k) => mind(k).recent.filter((r) => r.who === k && Date.now() - r.at < 240000).at(-1)).filter(Boolean).sort((a, b) => a.at - b.at).map((r) => r.text.replace(/\u0301/g, '').replace(/\s+/g, ' ').slice(0, 220));
  return { has, told, talk, between, saw, reflect, mind, voices, names, places: PLACES };
};
return module.exports; };
window.EXTRAS = (require) => { const module = {};
'use strict';
// Talking to the people who only come and go: customers, and the staff of the bar, the dumpling place, the gym, the hardware store and the bank.
// They have no memory of their own; the page sends along what was just said.
const fs = require('node:fs'); const path = require('node:path');
module.exports = function extras({ root, ask, items, level, lang, stress, fix = (s) => s }) {
  const data = () => JSON.parse(fs.readFileSync(path.join(root, 'content/extras.json'), 'utf8')); const { jobs } = data(); const str = (x, n) => String(x ?? '').slice(0, n); const plain = (s) => String(s).replace(/\u0301/g, '');
  /** x: { id, who, at, doing, log: [{ who, text }] } as the page knows them */
  async function talk(x, text, st, like = [], early = null) {
    const id = String(x.id); const staff = Object.hasOwn(jobs, id); const sells = staff ? items().filter((i) => i.seller === id) : []; const now = new Date(); let sent = false;
    const watch = early && ((s) => { if (sent) return; const m = /"ru"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(s); if (!m) return; let ru = ''; try { ru = fix(JSON.parse(m[1])); } catch { return; } if (ru) { sent = true; early(ru); } });
    const system = `You are ${staff ? jobs[id] : `${str(x.who, 60)}, an ordinary person with an ordinary job, a small worry today and a sense of humour`}. It is a snowy winter day in a Moscow courtyard district. This is a game, but to you it is simply your life. Never step out of it.
You are ${str(x.at, 120)}, ${str(x.doing, 200)}. It is ${now.toLocaleDateString('en-GB', { weekday: 'long' })}, ${now.toTimeString().slice(0, 5)}.${st.gun ? ' The person talking to you is holding a pistol in plain sight. React to that like a real person.' : ''}
A stranger talks to you: a foreigner who lives nearby and is learning ${lang} (${level()}). You speak only ${lang}, real spoken language in simple words, one or two very short lines. Answer what they actually said; be yourself, not a teacher; you may be curious, busy, amused or annoyed. If they were listening in on your conversation, you may tell them more about it or tease them. If they speak English, you hardly understand it; coax the ${lang} word out of them. Until you know whether they are a man or a woman, say "they" in the English.
${sells.length ? `YOU SELL (rubles): ${sells.map((i) => `${i.id} = ${plain(i.ru)} ${i.price}`).join(', ')}. Nothing else. They have ordered but not paid for: [${st.order}]. They have ${st.money} rubles in cash. "add" = ids they just ordered, "remove" = ids they cancelled, "paid" = true only when they have just agreed to pay for what they ordered.` : ''}${id === 'bank' ? `THEIR ACCOUNT: ${st.card} rubles in the bank, ${st.money} in cash. "cash" = rubles you hand them from the account just now (a minus number for money they pay in), only when they asked for it and named or agreed to the sum, never more than they have; else 0.` : ''}
Reply with JSON only:
{"heard":"<what they most likely said, in the language they used, correct spelling; empty if nothing>","ru":"<what you say, in ${lang}${stress}>","en":"<natural American English>","tip":"<in English: the corrected ${lang} and why, only for a real grammar or word mistake, else empty>","add":[],"remove":[],"paid":false,"cash":0}`;
    const log = (Array.isArray(x.log) ? x.log : []).slice(-16).map((l) => `${l.who === 'me' ? 'You' : l.who === 'user' ? 'The stranger' : 'The person with you'}: ${plain(str(l.text, 300))}`).join('\n');
    const j = await ask(system, `${log ? `What was just said:\n${log}\n\n` : ''}${text ? `The stranger now says to you: ${text}\n${like.length ? `That is speech recognition of a thick beginner accent and may be badly garbled. By sound alone it could also be: ${like.join(' / ')}. ` : ''}Work out what they most likely meant, put that in "heard", and answer that.` : 'The stranger has walked up to you and says nothing yet. Say something.'}`, watch);
    if (!j.ru) throw new Error('no answer'); const mine = new Set(sells.map((i) => i.id)); const pick = (a) => (Array.isArray(a) ? a.filter((k) => mine.has(k)) : []); const cash = id === 'bank' ? Math.round(Number(j.cash) || 0) : 0;
    return { heard: text ? str(j.heard || text, 300) : '', ru: str(j.ru, 400), en: str(j.en, 400), tip: str(j.tip, 300), add: pick(j.add), remove: pick(j.remove), paid: mine.size > 0 && j.paid === true, cash: Math.max(-Math.max(0, st.money), Math.min(Math.max(0, st.card), cash)), go: null, follow: null, ask: null };
  }
  return { talk, data };
};
return module.exports; };
