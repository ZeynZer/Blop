// Blop — « IA complète » : un vrai modèle de langage ouvert qui tourne dans le navigateur (transformers.js, WebGPU ou WASM).
// Chargé à part (Worker) pour que l'interface reste fluide. Téléchargé une fois, puis gardé en cache par le navigateur.
import { pipeline, TextStreamer, InterruptableStoppingCriteria } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';

let gen = null, loaded = '';
const stopper = new InterruptableStoppingCriteria();
const post = (m) => self.postMessage(m);

// null : pas de WebGPU ; sinon { f16 } (certaines cartes ne calculent pas en demi-précision).
async function gpuInfo() { try { const a = self.navigator && navigator.gpu && (await navigator.gpu.requestAdapter()); return a ? { f16: a.features.has('shader-f16') } : null; } catch (e) { return null; } }

// tries : [[appareil, modèle, précision], …] essayés dans l'ordre (la carte graphique d'abord, puis le processeur).
async function load({ tries }) {
  const sig = JSON.stringify(tries); if (gen && loaded === sig) return post({ type: 'ready', device: gen.__dev, id: gen.__id });
  const files = new Map();
  const progress_callback = (p) => {
    if (p.status === 'progress' && p.total) { files.set(p.file, [p.loaded, p.total]); let a = 0, b = 0; for (const [x, y] of files.values()) { a += x; b += y; } post({ type: 'progress', loaded: a, total: b }); }
  };
  const gpu = await gpuInfo(); let err = null;
  for (let [dev, id, dt] of tries) {
    if (dev === 'webgpu' && !gpu) continue;
    if (dev === 'webgpu' && !gpu.f16) dt = dt.replace('f16', '');
    try {
      files.clear(); gen = await pipeline('text-generation', id, { device: dev, dtype: dt, progress_callback });
      await gen([{ role: 'user', content: 'Bonjour' }], { max_new_tokens: 1, tokenizer_encode_kwargs: { enable_thinking: false } }); // essai : certaines erreurs n'arrivent qu'au calcul
      gen.__dev = dev; gen.__id = id; loaded = sig; post({ type: 'ready', device: dev, id }); return;
    } catch (e) { err = e; try { if (gen) await gen.dispose(); } catch (x) { /* rien */ } gen = null; post({ type: 'retry', error: String((e && e.message) || e) }); }
  }
  post({ type: 'error', error: String((err && err.message) || err || 'aucun appareil compatible') });
}

async function generate({ rid, messages, max, temperature }) {
  if (!gen) return post({ type: 'done', rid, text: '', error: 'pas chargé' });
  let text = '';
  const streamer = new TextStreamer(gen.tokenizer, { skip_prompt: true, skip_special_tokens: true, callback_function: (t) => { text += t; post({ type: 'tok', rid, t }); } });
  stopper.reset();
  try {
    const out = await gen(messages, {
      max_new_tokens: max, do_sample: temperature > 0.05, temperature: Math.max(0.05, temperature), top_p: 0.9, repetition_penalty: 1.08,
      streamer, stopping_criteria: stopper, tokenizer_encode_kwargs: { enable_thinking: false },
    });
    const last = out && out[0] && out[0].generated_text; text = Array.isArray(last) ? last.at(-1).content : text;
    post({ type: 'done', rid, text });
  } catch (e) { post({ type: 'done', rid, text, error: String(e && e.message || e) }); }
}

self.onmessage = ({ data: m }) => {
  if (m.type === 'load') load(m);
  else if (m.type === 'gen') generate(m);
  else if (m.type === 'stop') stopper.interrupt();
};
