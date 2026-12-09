// Blop — apprentissage autonome (GitHub Actions, workflow train.yml, chaque heure ; ou à la main : node tools/learn.mjs).
// 1. Lit les sujets que les visiteurs ont abordés (titres Wikipédia, Supabase blop_topics_list) et ceux ajoutés par l'admin.
// 2. Étudie chaque nouveau sujet sur Wikipédia (introduction de l'article), plus quelques sujets voisins des plus demandés.
// 3. S'auto-évalue : avec ce seul savoir (sans l'IA complète), retrouve-t-il le bon sujet quand on le lui demande ?
// 4. Publie model/savoir.json (lu par le navigateur : contexte de l'IA complète et réponses du cerveau rapide).
// Options : --max N (nouveaux sujets par séance, 40), --file sujets.json (essai hors ligne), --out chemin.
import fs from 'node:fs';
import { createBrain, reply, fillConf } from '../js/core.js';
import { SUPABASE_URL, SUPABASE_KEY } from '../js/config.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = arg('out', 'model/savoir.json'), MAX = +arg('max', 40), KEEP = 600, CHARS = 1300;
const say = (...a) => console.log('[savoir]', ...a);
const setOut = (k, v) => { if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`); };
const UA = { 'User-Agent': 'BlopBot/1.0 (https://github.com/ZeynZer/Blop; apprentissage horaire)' };
const key = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

async function rpc(fn) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY, 'Content-Type': 'application/json' }, body: '{}' });
  if (!r.ok) throw new Error(fn + ' : ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return r.json();
}
async function wp(params) {
  const u = 'https://fr.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...params });
  for (let i = 0; i < 3; i++) { try { const r = await fetch(u, { headers: UA }); if (r.ok) return await r.json(); } catch (e) { /* on réessaie */ } await new Promise((ok) => setTimeout(ok, 1500 * (i + 1))); }
  return null;
}
const tidy = (x) => String(x || '').replace(/\s*\([^()]{0,80}(?:prononcé|écouter|API|\/)[^()]*\)/g, '').replace(/\s+/g, ' ').trim();
function cut(x) { if (x.length <= CHARS) return x; const s = x.slice(0, CHARS), i = s.lastIndexOf('. '); return i > 300 ? s.slice(0, i + 1) : s + '…'; }
// Introduction d'un article (par titre exact, sinon par recherche). null si rien d'utile (homonymie, vide).
async function study(t) {
  for (const p of [{ titles: t, redirects: '1' }, { generator: 'search', gsrsearch: t, gsrlimit: '1' }]) {
    const j = await wp({ prop: 'extracts|info', exintro: '1', explaintext: '1', inprop: 'url', ...p }), pg = j && j.query && j.query.pages && j.query.pages[0];
    if (!pg || pg.missing || !pg.extract) continue;
    const x = tidy(pg.extract); if (x.length < 80 || /peut (?:désigner|faire référence)|homonymie|(?:différentes|plusieurs) significations/i.test(x.slice(0, 250))) continue;
    return { t: pg.title, x: cut(x), u: pg.fullurl };
  }
  return null;
}
async function related(t) { const j = await wp({ list: 'search', srsearch: 'morelike:' + t, srlimit: '3', srnamespace: '0' }); return ((j && j.query && j.query.search) || []).map((s) => s.title); }

let prev = { pages: [] }; try { prev = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch (e) { /* premier passage */ }
const pages = prev.pages || [], known = new Map(pages.map((p) => [key(p.t), p]));
const asked = arg('file') ? JSON.parse(fs.readFileSync(arg('file'), 'utf8')) : await rpc('blop_topics_list');
say(`${pages.length} sujets déjà appris, ${asked.length} sujets abordés`);
for (const a of asked) { const p = known.get(key(a.t)); if (p) p.n = Math.max(p.n || 1, a.n); }

const todo = asked.filter((a) => !known.has(key(a.t))).slice(0, MAX); let added = 0;
for (const a of todo) { const p = await study(a.t); if (p && !known.has(key(p.t))) { p.n = a.n; p.at = new Date().toISOString(); pages.push(p); known.set(key(p.t), p); known.set(key(a.t), p); added++; say('appris :', p.t); } }
// curiosité : quelques sujets voisins des plus demandés
const top = [...pages].sort((a, b) => (b.n || 1) - (a.n || 1)).slice(0, 6); let near = 0;
for (const p of top) { if (near >= Math.max(4, MAX / 4)) break; for (const t of await related(p.t)) { if (known.has(key(t)) || near >= Math.max(4, MAX / 4)) continue; const q = await study(t); if (q && !known.has(key(q.t))) { q.n = 0; q.at = new Date().toISOString(); q.voisin = p.t; pages.push(q); known.set(key(q.t), q); near++; say('voisin :', q.t); } } }

// on garde les plus demandés, puis les plus récents
pages.sort((a, b) => (b.n || 0) - (a.n || 0) || String(b.at).localeCompare(String(a.at))); pages.length = Math.min(pages.length, KEEP);
// auto-évaluation (cerveau rapide seul, sans leçons)
const brain = createBrain({ conf: fillConf({}), lessons: [], savoir: { pages } }); let ok = 0;
for (const p of pages) { const r = reply(brain, `c'est quoi ${p.t} ?`, { rng: () => 0.99 }); if (r && r.source === 'savoir' && r.wiki === p.t) ok++; }
const ev = { ok: pages.length ? ok / pages.length : 0, n: pages.length };
say(`auto-évaluation : ${ok}/${pages.length} sujets retrouvés (${(ev.ok * 100).toFixed(1)} %)`);
const changed = added + near > 0 || (pages.length > 0 && (!prev.eval || Math.abs(prev.eval.ok - ev.ok) > 0.001));
if (changed) { fs.mkdirSync(OUT.replace(/\/[^/]*$/, ''), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify({ v: 1, at: new Date().toISOString(), eval: ev, pages })); }
say(changed ? `publié : ${added} nouveaux, ${near} voisins` : 'rien de nouveau');
setOut('learned', changed ? 'oui' : 'non'); setOut('added', added + near);
