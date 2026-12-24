// Everything the chess players say, in Russian (the Norwegian game has its own copy of this file).
export const LANG = 'ru'; export const SPEAK = 'Russian';
export const PIECE = { p: ['пе́шка', 'péshka', 'pawn'], n: ['конь', 'kon’', 'knight'], b: ['слон', 'slon', 'bishop'], r: ['ладья́', 'lad’yá', 'rook'], q: ['ферзь', 'ferz’', 'queen'], k: ['коро́ль', 'karól’', 'king'] };
const FILE = { a: 'а', b: 'бэ', c: 'цэ', d: 'дэ', e: 'е', f: 'эф', g: 'жэ', h: 'аш' }; const RANK = ['оди́н', 'два', 'три', 'четы́ре', 'пять', 'шесть', 'семь', 'во́семь'];
export const CHECK = ['Шах!', 'Check!']; export const MATE = ['Мат!', 'Checkmate!'];
const cap = (s) => s[0].toUpperCase() + s.slice(1);
/** a move the way people say it: [what is written, what is spoken, English] */
export function sayMove(m, to) {
  if (m.castle) return m.castle === 'k' ? ['Коро́ткая рокиро́вка', 'Коро́ткая рокиро́вка', 'Castles short'] : ['Дли́нная рокиро́вка', 'Дли́нная рокиро́вка', 'Castles long'];
  const [ru, , en] = PIECE[m.piece.toLowerCase()]; const said = `${FILE[to[0]]} ${RANK[to[1] - 1]}`; const p = m.promo && PIECE[m.promo.toLowerCase()]; const t = m.take ? ' берёт ' : ' ';
  return [`${cap(ru)}${t}${to}${p ? `, ${p[0]}` : ''}`, `${cap(ru)}${t}${said}${p ? `, ${p[0]}` : ''}`, `${cap(en)} ${m.take ? 'takes' : 'to'} ${to}${p ? `, becomes a ${p[2]}` : ''}`];
}
export const WHERE_IS = (n) => `${FILE[n[0]]} ${RANK[n[1] - 1]}`;
const any = {
  yes: [['Дава́й сыгра́ем!', "Let's play!"], ['Почему́ бы и нет? Дава́й.', "Why not? Let's go."], ['В ша́хматы? С удово́льствием!', 'Chess? With pleasure!']],
  no: [['Не сейча́с, извини́.', 'Not now, sorry.'], ['Я в ша́хматы не о́чень. Мо́жет, пото́м.', "I'm not much of a chess player. Maybe later."], ['Дава́й попо́зже.', "Let's do it later."]],
  gun: [['Снача́ла убери́ пистоле́т.', 'Put the pistol away first.']], line: [['Подожди́, я в о́череди!', "Hang on, I'm in line!"]],
  first: [['Твои́ бе́лые. Ходи́.', "You're White. Your move."]], second: [['Я игра́ю бе́лыми.', "I'm White."]], again: [['Так, на чём мы останови́лись?', 'So, where were we?']],
  took: [['Спаси́бо за пода́рок!', 'Thanks for the gift!'], ['Э́то я заберу́.', "I'll take that."], ['Вку́сно!', 'Tasty!']], lost: [['Эй! Я его́ люби́л!', 'Hey! I loved that one!'], ['Ла́дно, забира́й.', 'Fine, take it.'], ['Так. Э́то бы́ло бо́льно.', 'Okay. That hurt.']],
  checked: [['Споко́йно, я ви́жу.', 'Easy, I see it.'], ['Ого́, шах!', 'Whoa, check!']], win: [['Мат! Хоро́шая па́ртия.', 'Checkmate! Good game.'], ['Мат. Ещё раз?', 'Checkmate. Again?']], lose: [['Всё, сдаю́сь. Ты молоде́ц!', "That's it, I give up. Well done!"], ['Мат! Как э́то вообще́ возмо́жно?', 'Checkmate! How is that even possible?']],
  draw: [['Ничья́. Все живы́.', 'A draw. Everybody lives.']], quit: [['Сдаёшься? Ну, ла́дно!', "You're giving up? Oh well!"]], leave: [['Ла́дно, пото́м доигра́ем.', "Okay, we'll finish it later."]],
};
// who is keen on it, how well they play, and a few words of their own
const E = { depth: 1, slip: 320 }; const M = { depth: 2, slip: 130 }; const G = { depth: 2, slip: 45 }; const TOP = { depth: 3, slip: 12 };
export const PLAYERS = {
  arkady: { keen: 1, level: TOP, yes: [['Голу́бчик! Я ждал э́того вопро́са весь день.', "My dear friend! I've been waiting for that question all day."]], win: [['Мат. Не огорча́йтесь, э́то была́ прекра́сная па́ртия.', "Checkmate. Don't be upset, it was a beautiful game."]], lose: [['Бра́во! Меня́ давно́ так краси́во не обы́грывали.', "Bravo! Nobody has beaten me that beautifully in a long time."]], took: [['Прошу́ проще́ния, но э́то моё.', 'I beg your pardon, but that is mine.']] },
  nina: { keen: 0.9, level: G, yes: [['Ох, де́точка. Сади́сь. То́лько не плачь пото́м.', "Oh, sweetie. Sit down. Just don't cry afterwards."]], took: [['А я говори́ла: не зева́й.', 'I told you: stay awake.']], win: [['Мат, де́точка. Пойдём, накормлю́.', "Checkmate, sweetie. Come on, I'll feed you."]] },
  bear: { keen: 1, level: E, yes: [['Брат! То́лько я хожу́ конём как хочу́. Шу́тка. Дава́й!', "Brother! But I move the knight however I like. Kidding. Let's go!"]], lose: [['Брат, я э́то специа́льно.', 'Brother, I did that on purpose.']], took: [['Коро́че, я его́ съел.', 'So, basically, I ate it.']] },
  tolya: { keen: 0.85, level: M, yes: [['Дава́й. Маши́на подождёт, она́ почти́ гото́ва.', "Let's do it. The car can wait, it's almost ready."]], took: [['Норма́льно всё. Пригоди́тся на запча́сти.', "It's all good. I can use it for spare parts."]] },
  kostya: { keen: 0.9, level: M, yes: [['Ну, как бы... дава́й.', "Well, I mean... let's."]], lose: [['Слу́шай, краси́во. Как пе́сня.', 'You know, that was beautiful. Like a song.']] },
  igor: { keen: 0.75, level: M, yes: [['Так, граждани́н, ша́хматы. Э́то мо́жно.', 'Right, citizen, chess. That is allowed.']], took: [['Изыма́ю. Для поря́дка.', "I'm confiscating this. Rules are rules."]] },
  lyosha: { keen: 0.7, level: G, yes: [['О́кей, пока́ нет клие́нтов.', 'Okay, while there are no customers.']], lost: [['Жесть.', 'Brutal.']], no: [['Не, у меня́ экза́мен. То́ есть рабо́та. И экза́мен.', 'Nah, I have an exam. I mean, work. And an exam.']] },
  rustam: { keen: 0.7, level: M, yes: [['Дорого́й! Ша́хматы и шаурма́, что ещё ну́жно?', 'My dear! Chess and shawarma, what else does anyone need?']], win: [['Мат, дорого́й! От души́!', 'Checkmate, my dear! From the heart!']] },
  galya: { keen: 0.65, level: M, yes: [['Ну что, ми́лый челове́к, оди́н раз. У меня́ това́р.', 'Well, dear, just once. I have stock to sort.']], no: [['Так, у меня́ рабо́та. Пото́м.', 'Right, I have work to do. Later.']] },
  vika: { keen: 0.6, level: E, yes: [['Норм, но бы́стро! Я бегу́.', "Cool, but fast! I'm running late."]], no: [['Щас не могу́, бегу́!', "Can't right now, gotta run!"]] },
};
export const LINES = any;
export const line = (who, kind) => { const l = PLAYERS[who]?.[kind] && Math.random() < 0.7 ? PLAYERS[who][kind] : any[kind]; return l[Math.floor(Math.random() * l.length)]; };
/** what counts as asking for a game when you say it out loud or type it */
export const asks = (t) => { const s = String(t).toLowerCase().replace(/\u0301/g, ''); return /шахмат|\bchess\b/.test(s) && (s.split(/\s+/).length < 4 || /сыгр|игра|парти|дава|хоч|хот|мож|\bplay|\bgame|\bwant|let'?s|\bwanna|\bup for/.test(s)); };
