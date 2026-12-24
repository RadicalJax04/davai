// Turns speech into text inside the player's own browser (Whisper small, Russian and English). The sound never leaves the computer.
import { env, AutoProcessor, AutoTokenizer, WhisperForConditionalGeneration, Tensor } from './transformers.min.js';
const NAME = 'onnx-community/whisper-small'; const REV = '36050c46d777d46dc4b5f43f6d90574fc38f8732'; const here = new URL('./', self.location.href).href; const test = new URL(self.location.href).searchParams.get('models');
env.allowLocalModels = !!test; env.allowRemoteModels = !test; if (test) env.localModelPath = test; env.backends.onnx.wasm.wasmPaths = here;
env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 2) >> 1)) : 1; // several cores only when the page is allowed them (sw.js)
const JUNK = /субтитр|продолжение следует|спасибо за просмотр|dimatorzok|подписывайтесь|thanks for watching|^you[.!]?$|^[\s.…]*$/i; // what Whisper makes of silence
let ready = null; const big = {};
const load = () => (ready ||= (async () => {
  const o = { revision: REV, progress_callback: (p) => { if (p.status === 'progress' && /onnx$/.test(p.file)) { big[p.file] = [p.loaded, p.total]; const s = Object.values(big).reduce((a, [l, t]) => [a[0] + l, a[1] + t], [0, 0]); if (s[1] > 2e8) postMessage({ got: s[0], of: s[1] }); } } };
  const [processor, tok, model] = await Promise.all([AutoProcessor.from_pretrained(NAME, o), AutoTokenizer.from_pretrained(NAME, o), WhisperForConditionalGeneration.from_pretrained(NAME, { ...o, dtype: 'q8', device: 'wasm' })]); postMessage({ ready: true });
  const id = (t) => tok.model.tokens_to_ids.get(t); const ids = (l) => new Tensor('int64', BigInt64Array.from(l.map(BigInt)), [1, l.length]);
  return { processor, tok, model, ids, SOT: id('<|startoftranscript|>'), PREV: id('<|startofprev|>'), DO: id('<|transcribe|>'), NT: id('<|notimestamps|>'), L: { ru: id('<|ru|>'), en: id('<|en|>') }, hint: { ru: tok.encode(' Здрасьте! Щас, секунду. Не, это всё. Блин, типа, давай.', { add_special_tokens: false }), en: tok.encode(' Dasha, Galya, Misha. How do I say this in Russian?', { add_special_tokens: false }) } };
})().catch((e) => { ready = null; throw e; }));
const wav = (buf) => { const b = new DataView(buf); let o = 12; while (b.getUint32(o, false) !== 0x64617461) o += 8 + b.getUint32(o + 4, true); const n = Math.min(b.getUint32(o + 4, true) >> 1, 480000); const f = new Float32Array(n); for (let i = 0; i < n; i++) f[i] = b.getInt16(o + 8 + i * 2, true) / 32768; return f; };
async function hear(buf, both) {
  const m = await load(); const { input_features } = await m.processor(wav(buf));
  const enc = new Tensor((await m.model.sessions.model.run({ input_features: input_features.ort_tensor })).last_hidden_state); // the slow part, done once for both steps below
  const first = await m.model({ encoder_outputs: enc, decoder_input_ids: m.ids([m.SOT]) }); const at = first.logits.data; const ru = at[m.L.ru]; const en = at[m.L.en];
  const lang = en - ru > (both ? 0 : 1.5) ? 'en' : 'ru'; // to the neighbours it has to be plainly English: a beginner's Russian often sounds a little like it
  const start = [m.PREV, ...m.hint[lang], m.SOT, m.L[lang], m.DO, m.NT];
  m.model._prepare_encoder_decoder_kwargs_for_generation = async ({ model_inputs }) => ({ ...model_inputs, encoder_outputs: enc }); // it would listen a second time otherwise
  const out = await m.model.generate({ inputs: input_features, decoder_input_ids: start, max_new_tokens: 120 });
  const text = m.tok.decode(out.tolist()[0].slice(start.length).map(Number), { skip_special_tokens: true }).trim(); return { text: JUNK.test(text) ? '' : text, lang };
}
let line = Promise.resolve();
onmessage = ({ data: { id, buf, both } }) => { line = line.then(async () => { try { if (!buf) { await load(); return postMessage({ id, ok: true }); } postMessage({ id, ...(await hear(buf, both)) }); } catch (e) { postMessage({ id, error: String(e?.message || e).slice(0, 200) }); } }); };
