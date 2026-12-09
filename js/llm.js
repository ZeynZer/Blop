// Blop — pilote de l'« IA complète » (modèle de langage dans js/llm-worker.js) et recherche Wikipédia en direct.
// Chaque modèle : la version carte graphique (WebGPU) et, sans elle, une version qui tourne sur le processeur (WASM).
// Du plus gros au plus petit. Sur téléphone, on part du léger ; après un plantage, on descend d'un cran.
const CPU = { id: 'onnx-community/Qwen3-0.6B-ONNX', dtype: 'q4', nom: 'Qwen3 0,6 milliard', size: 0.92 };
export const MODELS = {
  standard: { nom: 'LFM3 1,7 milliard', gpu: { id: 'onnx-community/LFM3-1.7B-ONNX', dtype: 'q4f16', size: 1.09 }, cpu: CPU },
  leger: { nom: 'LFM2 700 millions', gpu: { id: 'onnx-community/LFM2-700M-ONNX', dtype: 'q4f16', size: 0.5 }, cpu: CPU },
  mini: { nom: 'LFM2 350 millions', gpu: { id: 'onnx-community/LFM2-350M-ONNX', dtype: 'q4f16', size: 0.26 }, cpu: null },
};
const ORDER = ['standard', 'leger', 'mini'];
const WANT = 'blop.llm.v1', TRY = 'blop.llm.try', CAP = 'blop.llm.cap';
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* rien */ } } };
// Au démarrage : si le chargement précédent n'est jamais arrivé au bout, l'app a été fermée (mémoire du téléphone).
// On n'essaie plus tout seul, et on descend d'un cran pour la prochaine fois. Renvoie { from, to } ou null.
export function crashCheck() {
  const t = ls.get(TRY); if (!t) return null;
  ls.set(TRY, null); ls.set(WANT, null);
  const i = ORDER.indexOf(t), to = i >= 0 && i + 1 < ORDER.length ? ORDER[i + 1] : null;
  ls.set(CAP, to || 'aucun'); L.crash = { from: t, to }; return L.crash;
}
const capIndex = () => { const c = ls.get(CAP); return c === 'aucun' ? ORDER.length : Math.max(0, ORDER.indexOf(c)); };
export const L = { state: 'off', phase: '', loaded: 0, total: 0, device: '', key: '', error: '', gpu: null, crash: null };
const subs = new Set(); export const onChange = (f) => (subs.add(f), () => subs.delete(f));
const emit = () => subs.forEach((f) => f(L));
let worker = null, rid = 0; const pending = new Map();

export const wanted = () => { try { return localStorage.getItem(WANT) === '1'; } catch (e) { return false; } };
const want = (v) => ls.set(WANT, v ? '1' : null);
export async function hasGpu() { if (L.gpu !== null) return L.gpu; try { L.gpu = !!(navigator.gpu && (await navigator.gpu.requestAdapter())); } catch (e) { L.gpu = false; } return L.gpu; }
export const small = () => /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.deviceMemory && navigator.deviceMemory < 8);
// Modèle choisi par l'admin ; « auto » : le standard sur ordinateur avec WebGPU, le léger sur téléphone.
// Jamais plus gros que le cran autorisé après un plantage. null : trop lourd pour cet appareil.
export async function pick(ia) {
  const gpu = await hasGpu(), dev = gpu ? 'webgpu' : 'wasm', phone = small();
  if (ia.modele === 'perso' && ia.perso) { const id = ia.perso.trim(); return { key: 'perso', nom: id.split('/').pop(), size: 0, dev, tries: [['webgpu', id, 'q4f16'], ['wasm', id, 'q4']] }; }
  let i = Math.max(ORDER.indexOf(MODELS[ia.modele] ? ia.modele : phone ? 'leger' : 'standard'), phone ? ORDER.indexOf('leger') : 0, capIndex());
  if (i >= ORDER.length) return null;
  const key = ORDER[i], M = MODELS[key];
  if (!gpu) return phone ? null : { key, nom: CPU.nom, size: CPU.size, dev, tries: [['wasm', CPU.id, CPU.dtype]] }; // sans WebGPU : processeur, ordinateur seulement
  return { key, nom: M.nom, size: M.gpu.size, dev, tries: [['webgpu', M.gpu.id, M.gpu.dtype], ...(M.cpu && !phone ? [['wasm', M.cpu.id, M.cpu.dtype]] : [])] };
}
export const sizeText = (m) => (m.size ? `${String(m.size).replace('.', ',')} Go` : 'taille inconnue');

export async function start(ia) {
  if (L.state === 'loading' || L.state === 'ready') return;
  const m = await pick(ia); if (!m) { L.state = 'error'; L.error = 'trop lourd'; emit(); return; }
  want(true); ls.set(TRY, m.key); L.crash = null;
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* rien */ }
  Object.assign(L, { state: 'loading', phase: 'download', loaded: 0, total: 0, error: '', key: m.key, nom: m.nom, dev: m.dev }); emit();
  if (!worker) {
    worker = new Worker(new URL('./llm-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: d }) => {
      if (d.type === 'progress') { L.loaded = d.loaded; L.total = d.total; emit(); }
      else if (d.type === 'phase') { L.phase = d.phase; emit(); }
      else if (d.type === 'ready') { ls.set(TRY, null); L.state = 'ready'; L.device = d.device; if (d.device === 'wasm' && L.dev === 'webgpu' && L.key !== 'perso') L.nom = CPU.nom; emit(); }
      else if (d.type === 'error') { ls.set(TRY, null); want(false); L.state = 'error'; L.error = d.error; emit(); }
      else if (d.type === 'tok') { const p = pending.get(d.rid); if (p && p.onTok) p.onTok(d.t); }
      else if (d.type === 'done') { const p = pending.get(d.rid); pending.delete(d.rid); if (p) p.ok(d); }
    };
    worker.onerror = (e) => { ls.set(TRY, null); want(false); L.state = 'error'; L.error = (e && e.message) || 'module introuvable'; emit(); };
  }
  worker.postMessage({ type: 'load', tries: m.tries });
}
export function forget() { want(false); ls.set(TRY, null); if (worker) worker.terminate(); worker = null; for (const p of pending.values()) p.ok({ text: '', error: 'arrêt' }); pending.clear(); Object.assign(L, { state: 'off', loaded: 0, total: 0 }); emit(); }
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

/* ---------- IA en ligne (relais Supabase → Groq, offre gratuite) ---------- */
// C.state : 'inconnu' | 'ok' | 'hs' (quota épuisé, pas de clé, coupé) ; on réessaie 10 min après un « hs ».
export const C = { state: 'inconnu', until: 0, model: '', why: '' };
export const cloudUsable = (ia) => ia.serveur !== false && (C.state !== 'hs' || Date.now() > C.until);
let ctl = null;
export async function cloud(url, apikey, messages, { max, temperature, key }, onTok) {
  ctl = new AbortController(); let text = '';
  try {
    const r = await fetch(url, { method: 'POST', signal: ctl.signal, headers: { apikey, Authorization: 'Bearer ' + apikey, 'Content-Type': 'application/json' }, body: JSON.stringify({ messages, max, temperature, key: key || undefined }) });
    if (!r.ok || !r.body) {
      const j = await r.json().catch(() => ({})), why = j.error || 'http ' + r.status;
      if (r.status !== 429) { C.state = 'hs'; C.until = Date.now() + 10 * 60e3; } C.why = why; emit(); return { error: why, limit: r.status === 429 };
    }
    C.state = 'ok'; C.model = r.headers.get('X-Blop-Model') || ''; emit();
    const rd = r.body.getReader(), dec = new TextDecoder();
    for (;;) { const { done, value } = await rd.read(); if (done) break; const t = dec.decode(value, { stream: true }); if (t) { text += t; onTok(t); } }
    return { text };
  } catch (e) { if (e && e.name === 'AbortError') return { text, stopped: true }; if (!text) { C.state = 'hs'; C.until = Date.now() + 2 * 60e3; emit(); } return text ? { text } : { error: 'réseau' }; }
  finally { ctl = null; }
}
export const stopCloud = () => { if (ctl) ctl.abort(); };

/* ---------- Wikipédia en direct (lecture publique, CORS ouvert) ---------- */
export async function wiki(q, ms = 3500) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const u = 'https://fr.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', origin: '*', generator: 'search', gsrsearch: q, gsrlimit: '2', prop: 'extracts', exintro: '1', explaintext: '1', exsentences: '6', exlimit: '2', redirects: '1' });
    const j = await (await fetch(u, { signal: ctl.signal })).json(), pages = Object.values((j.query && j.query.pages) || {}).sort((a, b) => a.index - b.index);
    return pages.filter((p) => p.extract && p.extract.length > 60 && !/peut désigner|homonymie/i.test(p.extract.slice(0, 200))).slice(0, 1).map((p) => ({ title: p.title, text: p.extract.replace(/\s+/g, ' ').slice(0, 1400), wiki: true }));
  } catch (e) { return []; } finally { clearTimeout(t); }
}
