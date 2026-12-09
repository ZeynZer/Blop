// Blop — accès au serveur et au cerveau publié.
import { SUPABASE_URL, SUPABASE_KEY, REPO } from './config.js';
const KEY = 'blop.admin.v1';
const ERR = { forbidden: 'Clé admin refusée', weak_key: 'Clé trop courte (12 caractères minimum)', invalid_text: 'Texte manquant ou trop long', invalid_kind: 'Type de leçon inconnu', too_big: 'Réglages trop volumineux', too_many: 'Trop de leçons (5 000 max)', not_found: 'Introuvable', network: 'Pas de connexion' };
export async function rpc(fn, args = {}) {
  let r, j = null;
  try { r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args) }); j = await r.json().catch(() => null); }
  catch (e) { throw new Error(ERR.network); }
  if (!r.ok) { const m = (j && j.message) || 'network'; throw new Error(ERR[m] || m); }
  return j;
}
export const adminKey = () => { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } };
export const isAdmin = () => !!adminKey();
export async function login(key) { const r = await rpc('blop_claim', { p_key: key }); try { localStorage.setItem(KEY, key); } catch (e) { /* stockage indisponible */ } return r; }
export function logout() { try { localStorage.removeItem(KEY); } catch (e) { /* rien */ } }
export const admin = (fn, args = {}) => rpc(fn, { p_key: adminKey(), ...args });
export async function loadBrainData() {
  const cache = 'blop.data.v1';
  try { const d = await rpc('blop_get'); try { localStorage.setItem(cache, JSON.stringify(d)); } catch (e) { /* plein */ } return d; }
  catch (e) { try { return JSON.parse(localStorage.getItem(cache)); } catch (x) { return null; } }
}
export async function loadModel() {
  for (const u of [`model/model.json?t=${Date.now()}`, `https://raw.githubusercontent.com/${REPO}/main/model/model.json?t=${Date.now()}`]) {
    try { const r = await fetch(u, { cache: 'no-store' }); if (r.ok) return await r.json(); } catch (e) { /* suivant */ }
  }
  return null;
}
export async function loadSavoir() {
  for (const u of [`model/savoir.json?t=${Date.now()}`, `https://raw.githubusercontent.com/${REPO}/main/model/savoir.json?t=${Date.now()}`]) {
    try { const r = await fetch(u, { cache: 'no-store' }); if (r.ok) return await r.json(); } catch (e) { /* suivant */ }
  }
  return null;
}
export const seen = (t) => rpc('blop_seen', { p_t: t }).catch(() => {});
export const miss = (q) => rpc('blop_miss', { p_q: q }).catch(() => {});
