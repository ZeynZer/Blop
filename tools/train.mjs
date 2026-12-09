// Blop — entraînement continu (GitHub Actions, workflow train.yml, toutes les 20 min ; ou à la main : node tools/train.mjs).
// Lit les leçons et réglages (Supabase, blop_get), entraîne le réseau de neurones de compréhension et publie model/model.json.
//  - leçons changées → nouvel entraînement, en repartant du réseau précédent (les classes déjà connues gardent leurs poids) ;
//  - rien de changé → l'entraînement continue avec de nouvelles phrases inventées (fautes, mots en plus, synonymes…) ;
//    le modèle n'est publié que s'il progresse sur des phrases jamais vues.
// Options : --minutes N (budget, 8 par défaut), --file leçons.json (essai hors ligne), --out chemin.
import fs from 'node:fs';
import { train, trainHash, packNet, unpackNet, fillConf, classes, newNet, DIM } from '../js/core.js';
import { SUPABASE_URL, SUPABASE_KEY } from '../js/config.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = arg('out', 'model/model.json'), MIN = Math.max(0.2, Math.min(25, +arg('minutes', 8)));
const say = (...a) => console.log('[blop]', ...a);
const setOut = (k, v) => { if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`); };

async function load() {
  if (arg('file')) return JSON.parse(fs.readFileSync(arg('file'), 'utf8'));
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/blop_get`, { method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY, 'Content-Type': 'application/json' }, body: '{}' });
  if (!r.ok) throw new Error('lecture Supabase impossible : ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return r.json();
}

const data = await load(), lessons = data.lessons || [], conf = fillConf(data.conf), hash = trainHash(lessons, conf);
let prev = null; try { prev = JSON.parse(fs.readFileSync(OUT, 'utf8')); } catch (e) { /* premier entraînement */ }
const same = prev && prev.hash === hash, nCls = classes(lessons, conf).length;
say(`${lessons.length} leçons, ${nCls} sujets compris, empreinte ${hash}${prev ? ` (précédente ${prev.hash}, précision ${(prev.acc * 100).toFixed(1)} %)` : ' (aucun modèle)'}`);
if (same && prev.acc >= 0.995) { say('déjà au maximum, rien à faire'); setOut('changed', 'non'); process.exit(0); }

// Point de départ : le réseau précédent, colonnes de sortie remises dans le nouvel ordre des sujets.
let init = null; const seed = (Date.now() / 1000) >>> 0; // nouvelles phrases inventées à chaque séance
if (prev && prev.net) {
  try {
    const old = unpackNet(prev.net), ids = [...classes(lessons, conf).map((c) => c.id), '_'], H = old.H;
    const net = newNet(ids.length, H, seed);
    net.W1.set(old.W1.subarray(0, DIM * H)); net.b1.set(old.b1);
    ids.forEach((id, c) => { const o = prev.ids.indexOf(id); if (o < 0) return; for (let j = 0; j < H; j++) net.W2[j * ids.length + c] = old.W2[j * old.C + o]; net.b2[c] = old.b2[o]; });
    init = net;
  } catch (e) { say('ancien réseau illisible, on repart de zéro'); }
}
const t0 = Date.now();
const r = train(lessons, conf, { ms: MIN * 60000, seed, init, per: 30, maxEpochs: 100000, log: (ep, loss, acc) => { if (ep % 20 === 0) say(`époque ${ep} : erreur ${loss.toFixed(4)}, précision ${(acc * 100).toFixed(1)} %`); } });
const secs = Math.round((Date.now() - t0) / 1000);
say(`fini en ${secs} s : ${r.epochs} époques, ${r.samples} phrases d'entraînement, précision ${(r.acc * 100).toFixed(2)} % sur ${r.test} phrases jamais vues`);
const better = !same || !prev || r.acc > prev.acc + 0.002;
const hist = [...((prev && prev.hist) || []), { at: new Date().toISOString(), acc: Math.round(r.acc * 10000) / 10000, lessons: lessons.length, classes: nCls, kind: same ? 'continu' : 'nouveau', secs, epochs: r.epochs, kept: better }].slice(-150);
const runs = ((prev && prev.runs) || 0) + 1;
if (!better) {
  // pas de progrès : on ne republie pas le réseau, mais on garde la trace de la séance (fichier commité seulement s'il change autre chose que l'historique)
  say('pas mieux que le modèle publié : on garde l\'ancien');
  setOut('changed', 'non'); process.exit(0);
}
const model = { version: ((prev && prev.version) || 0) + 1, runs, at: new Date().toISOString(), hash, acc: r.acc, loss: r.loss, epochs: r.epochs, samples: r.samples, test: r.test, lessons: lessons.length, classes: nCls, ids: r.ids, net: packNet(r.net), hist };
fs.mkdirSync(OUT.replace(/\/[^/]+$/, ''), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(model));
say(`publié : version ${model.version} (${(fs.statSync(OUT).size / 1024).toFixed(0)} Ko)`);
setOut('changed', 'oui'); setOut('version', model.version);
