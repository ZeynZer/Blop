// Blop — « IA complète » : un vrai modèle de langage ouvert qui tourne dans le navigateur (transformers.js, WebGPU ou WASM).
// Chargé à part (Worker) pour que l'interface reste fluide. Téléchargé une fois, puis gardé en cache par le navigateur.
import { pipeline, TextStreamer, InterruptableStoppingCriteria } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';

let gen = null, loaded = '';
const stopper = new InterruptableStoppingCriteria();
const post = (m) => self.postMessage(m);

// null : pas de WebGPU ; sinon { f16 } (certaines cartes ne calculent pas en demi-précision).
async function gpuInfo() { try { const a = self.navigator && navigator.gpu && (await navigator.gpu.requestAdapter()); return a ? { f16: a.features.has('shader-f16') } : null; } catch (e) { return null; } }

// Téléchargement en flux directement vers le cache du navigateur (même clé que transformers.js) : le fichier du modèle
// ne passe jamais entier en mémoire pendant le téléchargement (sinon les téléphones ferment l'app).
const HF = 'https://huggingface.co/';
async function prefetch(id, dt) {
  const list = await (await fetch(`${HF}api/models/${id}/tree/main/onnx`)).json();
  const files = list.filter((f) => f.type === 'file' && new RegExp(`^onnx/model_${dt}\\.onnx(_data(_\\d+)?)?$`).test(f.path) && f.size > 0);
  if (!files.length) throw new Error('fichiers du modèle introuvables');
  const cache = await caches.open('transformers-cache'), url = (f) => `${HF}${id}/resolve/main/${f.path}`;
  // les autres modèles (un essai précédent trop lourd, par exemple) libèrent leur place
  const keep = new Set(files.map(url)); for (const k of await cache.keys()) if (/\/onnx\/model[^/]*\.onnx/.test(k.url) && !keep.has(k.url)) await cache.delete(k);
  const todo = []; for (const f of files) if (!(await cache.match(url(f)))) todo.push(f);
  const total = files.reduce((a, f) => a + f.size, 0); let done = total - todo.reduce((a, f) => a + f.size, 0);
  if (todo.length && navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); if (e.quota && e.quota - (e.usage || 0) < (total - done) * 1.05) throw new Error('place'); }
  post({ type: 'progress', loaded: done, total });
  for (const f of todo) {
    const r = await fetch(url(f)); if (!r.ok || !r.body) throw new Error('téléchargement : ' + r.status);
    let last = 0;
    const count = new TransformStream({ transform(chunk, c) { done += chunk.byteLength; c.enqueue(chunk); const t = Date.now(); if (t - last > 250) { last = t; post({ type: 'progress', loaded: done, total }); } } });
    await cache.put(url(f), new Response(r.body.pipeThrough(count), { headers: { 'content-type': 'application/octet-stream', 'content-length': String(f.size) } }));
    post({ type: 'progress', loaded: done, total });
  }
}

// tries : [[appareil, modèle, précision], …] essayés dans l'ordre (la carte graphique d'abord, puis le processeur).
async function load({ tries }) {
  const sig = JSON.stringify(tries); if (gen && loaded === sig) return post({ type: 'ready', device: gen.__dev, id: gen.__id });
  const gpu = await gpuInfo(); let err = null;
  for (let [dev, id, dt] of tries) {
    if (dev === 'webgpu' && !gpu) continue;
    if (dev === 'webgpu' && !gpu.f16) dt = dt.replace('f16', '');
    try {
      try { await prefetch(id, dt); } catch (e) { if (String(e && e.message) === 'place') throw e; post({ type: 'retry', error: 'cache : ' + String((e && e.message) || e) }); } // sinon transformers.js télécharge lui-même
      post({ type: 'phase', phase: 'init' });
      gen = await pipeline('text-generation', id, { device: dev, dtype: dt });
      await gen([{ role: 'user', content: 'Bonjour' }], { max_new_tokens: 1, tokenizer_encode_kwargs: { enable_thinking: false } }); // essai : certaines erreurs n'arrivent qu'au calcul
      gen.__dev = dev; gen.__id = id; loaded = sig; post({ type: 'ready', device: dev, id }); return;
    } catch (e) { err = e; try { if (gen) await gen.dispose(); } catch (x) { /* rien */ } gen = null; if (String(e && e.message) === 'place') break; post({ type: 'retry', error: String((e && e.message) || e) }); }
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
