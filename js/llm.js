// Blop — pilote de l'« IA complète » (modèle de langage dans js/llm-worker.js) et recherche Wikipédia en direct.
// Chaque modèle : la version carte graphique (WebGPU) et, sans elle, une version qui tourne sur le processeur (WASM).
const CPU = { id: 'onnx-community/Qwen3-0.6B-ONNX', dtype: 'q4', nom: 'Qwen3 0,6 milliard', size: 0.92 };
export const MODELS = {
  standard: { nom: 'LFM3 1,7 milliard', gpu: { id: 'onnx-community/LFM3-1.7B-ONNX', dtype: 'q4f16', size: 1.09 }, cpu: CPU },
  leger: { nom: 'Gemma 3 1 milliard', gpu: { id: 'onnx-community/gemma-3-1b-it-ONNX', dtype: 'q4f16', size: 0.76 }, cpu: CPU },
};
const WANT = 'blop.llm.v1';
export const L = { state: 'off', loaded: 0, total: 0, device: '', key: '', error: '', gpu: null };
const subs = new Set(); export const onChange = (f) => (subs.add(f), () => subs.delete(f));
const emit = () => subs.forEach((f) => f(L));
let worker = null, rid = 0; const pending = new Map();

export const wanted = () => { try { return localStorage.getItem(WANT) === '1'; } catch (e) { return false; } };
const want = (v) => { try { v ? localStorage.setItem(WANT, '1') : localStorage.removeItem(WANT); } catch (e) { /* rien */ } };
export async function hasGpu() { if (L.gpu !== null) return L.gpu; try { L.gpu = !!(navigator.gpu && (await navigator.gpu.requestAdapter())); } catch (e) { L.gpu = false; } return L.gpu; }
const small = () => /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.deviceMemory && navigator.deviceMemory < 8);
// Modèle choisi par l'admin ; « auto » : le standard sur un ordinateur avec WebGPU, le léger sinon.
export async function pick(ia) {
  const gpu = await hasGpu(), dev = gpu ? 'webgpu' : 'wasm';
  if (ia.modele === 'perso' && ia.perso) { const id = ia.perso.trim(); return { key: 'perso', nom: id.split('/').pop(), size: 0, dev, tries: [['webgpu', id, 'q4f16'], ['wasm', id, 'q4']] }; }
  const key = MODELS[ia.modele] ? ia.modele : gpu && !small() ? 'standard' : 'leger', M = MODELS[key], use = gpu ? M.gpu : M.cpu;
  return { key, nom: gpu ? M.nom : M.cpu.nom, size: use.size, dev, tries: [...(gpu ? [['webgpu', M.gpu.id, M.gpu.dtype]] : []), ['wasm', M.cpu.id, M.cpu.dtype]] };
}
export const sizeText = (m) => (m.size ? `${String(m.size).replace('.', ',')} Go` : 'taille inconnue');

export async function start(ia) {
  if (L.state === 'loading' || L.state === 'ready') return;
  const m = await pick(ia); want(true);
  Object.assign(L, { state: 'loading', loaded: 0, total: 0, error: '', key: m.key, nom: m.nom, dev: m.dev }); emit();
  if (!worker) {
    worker = new Worker(new URL('./llm-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: d }) => {
      if (d.type === 'progress') { L.loaded = d.loaded; L.total = d.total; emit(); }
      else if (d.type === 'ready') { L.state = 'ready'; L.device = d.device; if (d.device === 'wasm' && L.dev === 'webgpu' && L.key !== 'perso') L.nom = CPU.nom; emit(); }
      else if (d.type === 'error') { L.state = 'error'; L.error = d.error; emit(); }
      else if (d.type === 'tok') { const p = pending.get(d.rid); if (p && p.onTok) p.onTok(d.t); }
      else if (d.type === 'done') { const p = pending.get(d.rid); pending.delete(d.rid); if (p) p.ok(d); }
    };
    worker.onerror = (e) => { L.state = 'error'; L.error = (e && e.message) || 'module introuvable'; emit(); };
  }
  worker.postMessage({ type: 'load', tries: m.tries });
}
export function forget() { want(false); if (worker) worker.terminate(); worker = null; for (const p of pending.values()) p.ok({ text: '', error: 'arrêt' }); pending.clear(); Object.assign(L, { state: 'off', loaded: 0, total: 0 }); emit(); }
export const ready = () => L.state === 'ready';
export function generate(messages, { max = 400, temperature = 0.4 } = {}, onTok) {
  return new Promise((ok) => { const id = ++rid; pending.set(id, { ok, onTok }); worker.postMessage({ type: 'gen', rid: id, messages, max, temperature }); });
}
export const stop = () => worker && worker.postMessage({ type: 'stop' });
// Nettoyage du texte produit (balises de réflexion, présentation répétée).
export function clean(t, nom) {
  let s = String(t || '').replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim();
  const re = new RegExp(`^(?:(?:salut|coucou|bonjour)\\s*!?\\s*)?(?:je suis|moi c'est) ${nom}[^.!?\\n]*[.!?]\\s*`, 'i'); s = s.replace(re, '');
  return s.trim();
}

/* ---------- Wikipédia en direct (lecture publique, CORS ouvert) ---------- */
export async function wiki(q, ms = 3500) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const u = 'https://fr.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', origin: '*', generator: 'search', gsrsearch: q, gsrlimit: '2', prop: 'extracts', exintro: '1', explaintext: '1', exsentences: '6', exlimit: '2', redirects: '1' });
    const j = await (await fetch(u, { signal: ctl.signal })).json(), pages = Object.values((j.query && j.query.pages) || {}).sort((a, b) => a.index - b.index);
    return pages.filter((p) => p.extract && p.extract.length > 60 && !/peut désigner|homonymie/i.test(p.extract.slice(0, 200))).slice(0, 1).map((p) => ({ title: p.title, text: p.extract.replace(/\s+/g, ' ').slice(0, 1400), wiki: true }));
  } catch (e) { return []; } finally { clearTimeout(t); }
}
