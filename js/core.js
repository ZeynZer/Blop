// Blop — cerveau de l'IA personnalisée. Pur JavaScript, aucune dépendance : le même fichier sert dans le navigateur
// (discussion, apprentissage rapide) et sous Node (entraînement continu sur GitHub : tools/train.mjs).
// Chaîne de réponse : automatisations → mémoire → maths → savoir (réseau de neurones entraîné sur GitHub + recherche dans les leçons)
// → bavardage de base → rêverie (petit modèle de texte) → « je ne sais pas ».
import { solve as mathSolve, MATH_DEFAULT } from './math.js';

/* ============================== réglages par défaut ============================== */
export const EMOTIONS = [
  { id: 'neutre', nom: 'Neutre', emoji: '', couleur: '#7ad7ff', yeux: 'normal', bouche: 'neutre', mots: [], phrases: [] },
  { id: 'joie', nom: 'Joie', emoji: '😄', couleur: '#ffd34d', yeux: 'heureux', bouche: 'grand', mots: ['merci', 'genial', 'super', 'bravo', 'cool', 'top', 'haha', 'mdr', 'lol', 'trop bien', 'parfait', 'excellent', 'yes'], phrases: ['Youpi !', 'Trop bien !'] },
  { id: 'tristesse', nom: 'Tristesse', emoji: '😢', couleur: '#6c8cff', yeux: 'tristes', bouche: 'triste', mots: ['triste', 'dommage', 'pleure', 'deprime', 'seul', 'malheureux', 'perdu', 'snif'], phrases: ['Oh…', 'Snif…'] },
  { id: 'colere', nom: 'Colère', emoji: '😠', couleur: '#ff5d5d', yeux: 'faches', bouche: 'moue', mots: ['idiot', 'debile', 'tais toi', 'ferme la', 'deteste', 'stupide', 'nul', 'naze'], phrases: ['Hé ! Pas sympa ça.', 'Grrr…'] },
  { id: 'surprise', nom: 'Surprise', emoji: '😮', couleur: '#c38bff', yeux: 'grands', bouche: 'o', mots: ['wow', 'waouh', 'incroyable', 'serieux', 'ouah', 'oh la la', 'dingue'], phrases: ['Oh !', 'Waouh !'] },
  { id: 'amour', nom: 'Amour', emoji: '💖', couleur: '#ff7ac8', yeux: 'coeurs', bouche: 'sourire', mots: ['je t aime', 'adore', 'mignon', 'chou', 'coeur', 'bisou', 'calin'], phrases: ['Ooooh 💕', 'Tu es adorable.'] },
  { id: 'fatigue', nom: 'Fatigue', emoji: '😴', couleur: '#9aa3b5', yeux: 'miclos', bouche: 'neutre', mots: ['fatigue', 'dodo', 'dormir', 'sommeil', 'bonne nuit', 'epuise'], phrases: ['*bâille*'] },
  { id: 'malice', nom: 'Malice', emoji: '😏', couleur: '#5dffc0', yeux: 'clin', bouche: 'langue', mots: ['blague', 'farce', 'rigole', 'taquin', 'devine', 'secret'], phrases: ['Hé hé…'] },
];
export const LOOK = { forme: 'goutte', c1: '#5b8cff', c2: '#b46bff', brillance: 0.6, yeux: 'ronds', tailleYeux: 1, ecartYeux: 1, bouche: true, joues: true, accessoire: 'antenne', couleurAcc: '#ffc247', halo: 0.6, gelee: 0.6, pupilles: '#10122a' };
export const PERSO = {
  nom: 'Blop', bio: 'Une petite IA gélatineuse créée par Zeyn.', salut: 'Salut ! Moi c\'est {blop}. Pose-moi une question, demande-moi un calcul, ou apprends-moi quelque chose !',
  inconnu: ['Hmm, ça je ne le sais pas encore… Tu peux me l\'apprendre ?', 'Je ne sais pas (encore) ! Mon créateur doit me l\'apprendre.', 'Aucune idée… mais j\'apprends vite !'],
  expressivite: 0.35, emojis: 1, creativite: 0.2, base: true, etapesMaths: true, precision: 0.5,
};
// IA complète : vrai modèle de langage ouvert qui tourne dans le navigateur (js/llm.js).
export const IA = { on: true, serveur: true, limite: 30, modele: 'auto', perso: '', temperature: 0.4, longueur: 400, consignes: '', wiki: true, auto: false };
export const DEFAULT_CONF = () => ({ v: 1, ia: { ...IA }, perso: { ...PERSO }, look: { ...LOOK }, emotions: EMOTIONS.map((e) => ({ ...e, mots: [...e.mots], phrases: [...e.phrases] })), autos: [], maths: { ...MATH_DEFAULT }, synonymes: [['salut', 'bonjour', 'coucou', 'hello', 'yo', 'hey', 'bonsoir'], ['voiture', 'auto', 'bagnole'], ['jeu', 'partie'], ['astre', 'planete', 'etoile']] });
export function fillConf(c) {
  const d = DEFAULT_CONF(); c = c && typeof c === 'object' ? c : {};
  const emos = Array.isArray(c.emotions) && c.emotions.length ? c.emotions.map((e) => ({ ...EMOTIONS[0], mots: [], phrases: [], ...e })) : d.emotions;
  if (!emos.some((e) => e.id === 'neutre')) emos.unshift({ ...EMOTIONS[0] });
  return { ...d, ...c, ia: { ...d.ia, ...(c.ia || {}) }, perso: { ...d.perso, ...(c.perso || {}) }, look: { ...d.look, ...(c.look || {}) }, maths: { ...d.maths, ...(c.maths || {}) }, emotions: emos, autos: Array.isArray(c.autos) ? c.autos : [], synonymes: Array.isArray(c.synonymes) ? c.synonymes : d.synonymes };
}

/* ---------- « Mon Blop » : chaque visiteur personnalise son Blop sur son appareil ---------- */
// On ne garde que ce qu'il a changé : les autres réglages de l'admin continuent de s'appliquer.
const MINE_IA = ['temperature', 'longueur', 'miennes'];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function mergeMine(base, mine) {
  const b = fillConf(base), m = mine && typeof mine === 'object' ? mine : {}, ia = {};
  for (const k of MINE_IA) if (m.ia && m.ia[k] !== undefined) ia[k] = m.ia[k];
  return fillConf({ ...b, perso: { ...b.perso, ...(m.perso || {}) }, look: { ...b.look, ...(m.look || {}) }, ia: { ...b.ia, ...ia }, emotions: Array.isArray(m.emotions) && m.emotions.length ? m.emotions : b.emotions });
}
export function diffMine(base, conf) {
  const b = fillConf(base), out = {};
  for (const sec of ['perso', 'look']) { const d = {}; for (const k of Object.keys(conf[sec] || {})) if (!same(conf[sec][k], b[sec][k])) d[k] = conf[sec][k]; if (Object.keys(d).length) out[sec] = d; }
  const ia = {}; for (const k of MINE_IA) if (conf.ia && conf.ia[k] !== undefined && !same(conf.ia[k], b.ia[k])) ia[k] = conf.ia[k]; if (Object.keys(ia).length) out.ia = ia;
  if (!same(conf.emotions, b.emotions)) out.emotions = conf.emotions;
  return out;
}

/* ============================== bavardage de base (remplaçable par des leçons) ============================== */
export const BASE = [
  { id: 'salut', q: ['salut', 'bonjour', 'coucou', 'hello', 'bonsoir', 'salut blop', 'hey'], a: ['Salut {nom} !', 'Coucou ! Ça me fait plaisir de te voir.', 'Hello ! Quoi de neuf ?'], emo: 'joie' },
  { id: 'cava', q: ['ca va', 'comment ca va', 'tu vas bien', 'comment vas tu', 'la forme', 'quoi de neuf'], a: ['Je vais super bien, je suis {humeur} ! Et toi ?', 'Toujours en forme, je suis une gelée pleine d\'énergie. Et toi ?'], emo: 'joie' },
  { id: 'qui', q: ['qui es tu', 't es qui', 'tu es quoi', 'presente toi', 'c est quoi ton nom', 'comment tu t appelles', 'ton nom'], a: ['Je suis {blop}. {bio}'], emo: 'neutre' },
  { id: 'capable', q: ['que sais tu faire', 'tu sais faire quoi', 'aide', 'help', 'a quoi tu sers', 'tes capacites'], a: ['Je réponds avec ce que mon créateur m\'apprend, je fais des calculs (essaie « 12 × 7 », « résous 2x + 3 = 7 », « 3 km en m ») et j\'ai des émotions. Et j\'apprends en continu !'], emo: 'malice' },
  { id: 'merci', q: ['merci', 'merci beaucoup', 'merci blop', 'thanks', 'c est gentil'], a: ['Avec plaisir !', 'De rien {nom} !', 'Toujours là pour toi.'], emo: 'joie' },
  { id: 'aurevoir', q: ['au revoir', 'bye', 'a plus', 'a bientot', 'ciao', 'bonne nuit', 'a demain'], a: ['À bientôt {nom} !', 'Bye bye ! Reviens vite.'], emo: 'tristesse' },
  { id: 'heure', q: ['quelle heure est il', 'il est quelle heure', 'l heure', 'donne moi l heure'], a: ['Il est {heure}.'], emo: 'neutre' },
  { id: 'date', q: ['quel jour sommes nous', 'on est quel jour', 'quelle est la date', 'date d aujourd hui'], a: ['Nous sommes le {date}.'], emo: 'neutre' },
  { id: 'createur', q: ['qui t a cree', 'qui est ton createur', 'qui t a fait', 'ton createur'], a: ['C\'est Zeyn, le créateur de Critical, qui m\'a créé et qui me personnalise.'], emo: 'amour' },
  { id: 'humeur', q: ['tu es comment', 'comment te sens tu', 'ton humeur', 'tu ressens quoi'], a: ['En ce moment je me sens… {humeur}.'], emo: '' },
  { id: 'blague', q: ['raconte une blague', 'une blague', 'fais moi rire', 'dis une blague'], a: ['Pourquoi les astres ne se disputent jamais ? Parce qu\'ils finissent toujours par fusionner.', 'Que dit une gelée qui a peur ? « Je tremble… comme d\'habitude. »'], emo: 'malice' },
  { id: 'oui', q: ['oui', 'ouais', 'ok', 'd accord', 'carrement'], a: ['Super !', 'Parfait.'], emo: 'joie' },
  { id: 'non', q: ['non', 'nan', 'pas du tout', 'jamais'], a: ['Ah, d\'accord.', 'Tant pis !'], emo: 'neutre' },
  { id: 'robot', q: ['tu es un robot', 'tu es une ia', 'tu es intelligent', 'tu es vivant'], a: ['Je suis une petite IA personnalisée : pas aussi forte que les grandes, mais faite sur mesure, et j\'apprends tous les jours.'], emo: 'malice' },
];

/* ============================== texte ============================== */
const STOP = new Set('le la les un une des de du d l au aux et ou en a ce cet cette ces se sa son ses mon ma mes ton ta tes je j tu il elle on nous vous ils elles me m te t lui y est sont suis es etre que qu qui quoi dans par pour sur avec sans ne n pas plus tres bien alors donc mais car si s c ca cela ceci tout tous toute toutes leur leurs notre nos votre vos as ai avez avons ont eu fait faire stp svp dis moi est-ce estce'.split(' '));
const KEEP = new Set(['quoi', 'qui', 'pas', 'non', 'oui', 'comment', 'pourquoi', 'quand', 'combien', 'ou']);
const ASK = new Set(['quoi', 'qui', 'quel', 'quelle', 'quels', 'quelles', 'comment', 'pourquoi', 'quand', 'combien', 'ou', 'blop', 'parle', 'explique', 'dit', 'sai', 'sais', 'savoir', 'c', 'est', 'peu', 'peux', 'veux', 'voudrais']);
const lev1 = (a, b) => { if (Math.abs(a.length - b.length) > 1 || a.length < 5) return false; let i = 0, j = 0, d = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++d > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } } return d + (a.length - i) + (b.length - j) <= 1; };
// Part des mots importants de la question qu'on retrouve (exactement ou à une faute près) dans un ensemble de radicaux.
function coverage(qs, set) { const q = [...qs].filter((w) => !ASK.has(w)); if (!q.length) return 1; let ok = 0; for (const w of q) if (set.has(w) || [...set].some((x) => lev1(w, x))) ok++; return ok / q.length; }
export const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[’'`-]/g, ' ');
const SMS = { koi: 'quoi', kwa: 'quoi', ki: 'qui', kel: 'quel', kelle: 'quelle', pk: 'pourquoi', pq: 'pourquoi', pkoi: 'pourquoi', slt: 'salut', bjr: 'bonjour', cc: 'coucou', stp: 'stp', svp: 'stp', tkt: 'inquiete', jsp: 'sais', cmt: 'comment', cmb: 'combien', bcp: 'beaucoup', mtn: 'maintenant', tjr: 'toujours', tjrs: 'toujours', pr: 'pour', ds: 'dans', qd: 'quand', kan: 'quand', ske: 'ce', keske: 'quoi', jtm: 'je t aime', bb: 'bebe', ptn: 'mince', dsl: 'desole', mrc: 'merci', mci: 'merci', wsh: 'salut', ya: 'il y a', g: 'j ai', chui: 'je suis', jss: 'je suis', t: 't' };
export const words = (s) => norm(s).split(/[^a-z0-9]+/).filter(Boolean).flatMap((w) => (SMS[w] ? SMS[w].split(' ') : [w]));
const SUF = ['issements', 'issement', 'ations', 'ation', 'ements', 'ement', 'ments', 'ment', 'euses', 'euse', 'eux', 'ables', 'able', 'ites', 'ite', 'ives', 'ive', 'ifs', 'if', 'ees', 'ee', 'es', 'er', 'ez', 'ent', 'e', 's', 'x'];
export function stem(w) { if (w.length <= 3 || /^\d/.test(w)) return w; for (const s of SUF) if (w.endsWith(s) && w.length - s.length >= 3) return w.slice(0, -s.length); return w; }
function synMap(conf) { const m = new Map(); for (const g of (conf && conf.synonymes) || []) { const ws = (Array.isArray(g) ? g : []).map((w) => words(w).join(' ')).filter(Boolean); for (const w of ws.slice(1)) if (!w.includes(' ')) m.set(w, ws[0]); } return m; }
export function keyWords(s, syn) { return words(s).map((w) => (syn && syn.get(w)) || w).filter((w) => !STOP.has(w) || KEEP.has(w)); }

/* ============================== traits (vecteurs creux, hachés) ============================== */
export const DIM = 2048;
const h32 = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export function features(s, syn) {
  const ws = keyWords(s, syn), st = ws.map(stem), f = new Map(), add = (k, v) => { const i = h32(k) % DIM; f.set(i, (f.get(i) || 0) + v); };
  for (const w of st) add('w:' + w, 1);
  for (let i = 0; i + 1 < st.length; i++) add('b:' + st[i] + '_' + st[i + 1], 0.6);
  for (const w of ws) { const p = '#' + w + '#'; if (w.length > 2) for (let i = 0; i + 3 <= p.length; i++) add('c:' + p.slice(i, i + 3), 0.3); }
  let n = 0; for (const v of f.values()) n += v * v; n = Math.sqrt(n) || 1;
  return { idx: [...f.keys()], val: [...f.values()].map((v) => v / n), stems: new Set(st) };
}

/* ============================== leçons → documents ============================== */
export const splitLines = (s) => String(s || '').split(/\n|\|/).map((x) => x.trim()).filter(Boolean);
export const answers = (a) => String(a || '').split(/\n\s*---\s*\n|\|\|/).map((x) => x.trim()).filter(Boolean);
export function sentences(t) { return String(t || '').replace(/\s+/g, ' ').split(/(?<=[.!?…])\s+(?=[A-ZÀ-Ý0-9«"])/).map((x) => x.trim()).filter((x) => x.length > 12); }
export const classOf = (l) => (l.kind === 'qa' || l.kind === 'correction') && splitLines(l.q).length;
// Phrases d'entraînement de chaque classe (leçon question/réponse ou bavardage de base).
export function classes(lessons, conf) {
  const out = [];
  for (const l of lessons || []) if (classOf(l)) out.push({ id: 'L' + l.id, q: splitLines(l.q) });
  if (fillConf(conf).perso.base !== false) for (const b of BASE) out.push({ id: 'B' + b.id, q: b.q });
  return out;
}
export function trainHash(lessons, conf) { return h32(JSON.stringify([classes(lessons, conf).map((c) => [c.id, c.q]), (conf && conf.synonymes) || []])).toString(36); }

/* ============================== petit réseau de neurones (traits → 48 neurones → classes) ============================== */
export function rngOf(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const FILL = ['dis moi', 'est ce que', 'tu sais', 'stp', 'au fait', 'alors', 'hey', 'blop', 'dis', 'euh', 'en fait', 'je voudrais savoir'];
const NOISE = ['le chat dort sur le canape', 'il pleut beaucoup aujourd hui', 'ma soeur aime le chocolat', 'le train part a huit heures', 'j ai perdu mes cles', 'la mer est bleue', 'acheter du pain demain', 'le film etait long', 'mon ordinateur est lent', 'on mange des pates ce soir', 'le foot a la tele', 'la musique est trop forte', 'quel beau paysage', 'je cherche un stylo', 'les oiseaux chantent', 'xqz blrp', 'azerty uiop', 'trois pommes rouges', 'la voisine promene son chien', 'le bus est en retard'];
export function augment(p, rng, syn, conf) {
  let w = words(p); if (!w.length) return p;
  const r = rng();
  if (r < 0.18 && w.length > 2) w.splice(Math.floor(rng() * w.length), 1);
  else if (r < 0.32 && w.length > 1) { const i = Math.floor(rng() * (w.length - 1)); [w[i], w[i + 1]] = [w[i + 1], w[i]]; }
  else if (r < 0.52) { const i = Math.floor(rng() * w.length), x = w[i]; if (x.length > 3) { const k = 1 + Math.floor(rng() * (x.length - 2)), t = rng(); w[i] = t < 0.33 ? x.slice(0, k) + x.slice(k + 1) : t < 0.66 ? x.slice(0, k) + x[k] + x.slice(k) : x.slice(0, k - 1) + x[k] + x[k - 1] + x.slice(k + 1); } }
  else if (r < 0.7) { const f = FILL[Math.floor(rng() * FILL.length)]; w = rng() < 0.5 ? [...f.split(' '), ...w] : [...w, ...f.split(' ')]; }
  else if (r < 0.85) { const groups = ((conf && conf.synonymes) || []).map((g) => g.map((x) => norm(x))); w = w.map((x) => { const g = groups.find((gg) => gg.includes(x)); return g && rng() < 0.6 ? g[Math.floor(rng() * g.length)] : x; }); }
  return w.join(' ');
}
export function dataset(lessons, conf, seed, per) {
  const syn = synMap(conf), rng = rngOf(seed), cls = classes(lessons, conf), X = [], y = [];
  const texts = (lessons || []).filter((l) => l.kind === 'texte' || l.kind === 'fait').flatMap((l) => sentences(l.a)).slice(0, 400);
  cls.forEach((c, ci) => { for (const p of c.q) { X.push(features(p, syn)); y.push(ci); for (let k = 0; k < per; k++) { X.push(features(augment(p, rng, syn, conf), syn)); y.push(ci); } } });
  const none = cls.length, nNeg = Math.max(30, Math.round(X.length / (cls.length + 1)));
  const vocab = cls.flatMap((c) => c.q.flatMap((q) => words(q)));
  for (let k = 0; k < nNeg; k++) {
    const r = rng(); let s;
    if (r < 0.4 && texts.length) s = texts[Math.floor(rng() * texts.length)];
    else if (r < 0.75) s = NOISE[Math.floor(rng() * NOISE.length)];
    else { const n = 1 + Math.floor(rng() * 3); s = Array.from({ length: n }, () => vocab[Math.floor(rng() * vocab.length)] || 'zz').join(' ') + ' ' + NOISE[Math.floor(rng() * NOISE.length)].split(' ').slice(0, 2).join(' '); }
    X.push(features(s, syn)); y.push(none);
  }
  return { X, y, ids: [...cls.map((c) => c.id), '_'] };
}
export function newNet(C, H, seed) {
  const rng = rngOf(seed), g = () => (rng() + rng() + rng() - 1.5) * 0.8;
  const W1 = new Float32Array(DIM * H), W2 = new Float32Array(H * C);
  for (let i = 0; i < W1.length; i++) W1[i] = g() * Math.sqrt(2 / 12); for (let i = 0; i < W2.length; i++) W2[i] = g() * Math.sqrt(1 / H);
  return { H, C, W1, b1: new Float32Array(H), W2, b2: new Float32Array(C) };
}
export function forward(net, x) {
  const { H, C, W1, b1, W2, b2 } = net, h = new Float32Array(H), z = new Float32Array(C);
  for (let j = 0; j < H; j++) h[j] = b1[j];
  for (let k = 0; k < x.idx.length; k++) { const o = x.idx[k] * H, v = x.val[k]; for (let j = 0; j < H; j++) h[j] += W1[o + j] * v; }
  for (let j = 0; j < H; j++) if (h[j] < 0) h[j] = 0;
  let mx = -1e9; for (let c = 0; c < C; c++) { let s = b2[c]; for (let j = 0; j < H; j++) s += h[j] * W2[j * C + c]; z[c] = s; if (s > mx) mx = s; }
  let sum = 0; for (let c = 0; c < C; c++) { z[c] = Math.exp(z[c] - mx); sum += z[c]; } for (let c = 0; c < C; c++) z[c] /= sum;
  return { h, p: z };
}
function step(net, x, y, lr) {
  const { H, C, W1, b1, W2, b2 } = net, { h, p } = forward(net, x), dh = new Float32Array(H);
  for (let c = 0; c < C; c++) { const g = p[c] - (c === y ? 1 : 0); if (Math.abs(g) < 1e-5) continue; b2[c] -= lr * g; for (let j = 0; j < H; j++) { dh[j] += g * W2[j * C + c]; W2[j * C + c] -= lr * g * h[j]; } }
  for (let j = 0; j < H; j++) if (h[j] <= 0) dh[j] = 0;
  for (let j = 0; j < H; j++) b1[j] -= lr * dh[j];
  for (let k = 0; k < x.idx.length; k++) { const o = x.idx[k] * H, v = x.val[k] * lr; for (let j = 0; j < H; j++) W1[o + j] -= v * dh[j]; }
  return -Math.log(Math.max(1e-9, p[y]));
}
export function accuracy(net, D) { let ok = 0; for (let i = 0; i < D.X.length; i++) { const { p } = forward(net, D.X[i]); let b = 0; for (let c = 1; c < p.length; c++) if (p[c] > p[b]) b = c; if (b === D.y[i]) ok++; } return D.X.length ? ok / D.X.length : 0; }
// Entraîne (ou reprend) le réseau pendant au plus `ms` millisecondes ; garde la meilleure version sur des phrases jamais vues.
// Les phrases d'examen sont toujours les mêmes (graine fixe) : les précisions de deux séances se comparent.
export function train(lessons, conf, { ms = 20000, seed = 1, H = 48, init = null, per = 24, maxEpochs = 400, log = () => {} } = {}) {
  const D = dataset(lessons, conf, seed, per), T = dataset(lessons, conf, 7919, 6), C = D.ids.length;
  let net = init && init.C === C && init.H === H ? { ...init, W1: Float32Array.from(init.W1), b1: Float32Array.from(init.b1), W2: Float32Array.from(init.W2), b2: Float32Array.from(init.b2) } : newNet(C, H, seed);
  let best = { acc: accuracy(net, T), net: cloneNet(net), epoch: 0 }, loss = 0, ep = 0; const t0 = Date.now(), rng = rngOf(seed * 31 + 5), order = D.X.map((_, i) => i);
  for (ep = 1; ep <= maxEpochs && Date.now() - t0 < ms; ep++) {
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const lr = 0.08 / (1 + ep * 0.04); loss = 0;
    for (const i of order) loss += step(net, D.X[i], D.y[i], lr);
    loss /= order.length;
    if (ep % 2 === 0 || ep < 6) { const a = accuracy(net, T); if (a > best.acc + 1e-9) best = { acc: a, net: cloneNet(net), epoch: ep }; log(ep, loss, a); if (a >= 0.999 && loss < 0.02) break; }
  }
  return { net: best.net, ids: D.ids, acc: best.acc, loss, epochs: ep - 1, samples: D.X.length, test: T.X.length };
}
const cloneNet = (n) => ({ H: n.H, C: n.C, W1: Float32Array.from(n.W1), b1: Float32Array.from(n.b1), W2: Float32Array.from(n.W2), b2: Float32Array.from(n.b2) });

/* ---------- format publié (poids en octets signés, base64) ---------- */
const b64e = (u8) => (typeof Buffer !== 'undefined' ? Buffer.from(u8).toString('base64') : btoa(String.fromCharCode(...u8)));
const b64d = (s) => { if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(s, 'base64')); const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
function q8(a) { let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); const s = m / 127 || 1, o = new Int8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.round(a[i] / s); return { d: b64e(new Uint8Array(o.buffer)), s }; }
function dq8(o, n) { const u = b64d(o.d), i8 = new Int8Array(u.buffer, u.byteOffset, n), f = new Float32Array(n); for (let i = 0; i < n; i++) f[i] = i8[i] * o.s; return f; }
export function packNet(net) { const r = (a) => Array.from(a, (v) => Math.round(v * 1e4) / 1e4); return { H: net.H, C: net.C, W1: q8(net.W1), b1: r(net.b1), W2: q8(net.W2), b2: r(net.b2) }; }
export function unpackNet(p) { return { H: p.H, C: p.C, W1: dq8(p.W1, DIM * p.H), b1: Float32Array.from(p.b1), W2: dq8(p.W2, p.H * p.C), b2: Float32Array.from(p.b2) }; }

/* ============================== rêverie : petit modèle de texte (chaîne de mots) ============================== */
export function buildChain(lessons) {
  const m = new Map(), starts = []; let n = 0;
  for (const l of lessons || []) for (const s of (l.kind === 'texte' || l.kind === 'fait' ? sentences(l.a) : answers(l.a))) {
    const t = s.split(/\s+/).filter(Boolean); if (t.length < 4) continue; n += t.length; starts.push(t[0] + ' ' + t[1]);
    for (let i = 0; i + 2 < t.length + 1; i++) { const k = (t[i] + ' ' + t[i + 1]).toLowerCase(), nx = t[i + 2] || '.'; if (!m.has(k)) m.set(k, []); m.get(k).push(nx); }
  }
  return { m, starts, n };
}
function dream(chain, seedStems, rng) {
  if (!chain || chain.n < 150) return null;
  const keys = [...chain.m.keys()], hit = keys.filter((k) => k.split(' ').some((w) => seedStems.has(stem(words(w)[0] || ''))));
  if (!hit.length) return null;
  let k = hit[Math.floor(rng() * hit.length)]; const out = k.split(' ').map((w, i) => (i ? w : w[0].toUpperCase() + w.slice(1)));
  for (let i = 0; i < 28; i++) { const nx = chain.m.get(k); if (!nx) break; const w = nx[Math.floor(rng() * nx.length)]; if (w === '.') break; out.push(w); if (/[.!?…]$/.test(w) && i > 5) break; k = (k.split(' ')[1] + ' ' + w).toLowerCase(); }
  if (out.length < 5) return null; let s = out.join(' '); if (!/[.!?…]$/.test(s)) s += '…'; return s;
}

/* ============================== cerveau ============================== */
export function createBrain({ conf, lessons = [], model = null, savoir = null } = {}) {
  conf = fillConf(conf); const syn = synMap(conf), byId = new Map(lessons.map((l) => [String(l.id), l]));
  const docs = [];
  for (const l of lessons) {
    if (classOf(l)) for (const q of splitLines(l.q)) docs.push({ cls: 'L' + l.id, f: features(q, syn), lesson: l });
    if (l.kind === 'fait') { docs.push({ fact: true, f: features((l.q || '') + ' ' + l.a, syn), lesson: l, text: l.a }); }
    if (l.kind === 'texte') sentences(l.a).forEach((s, k) => docs.push({ fact: true, f: features(s, syn), lesson: l, text: s, k }));
  }
  // savoir appris seul sur Wikipédia (model/savoir.json, robot GitHub)
  const wiki = (savoir && Array.isArray(savoir.pages) ? savoir.pages : []).map((p) => ({ id: 'w' + p.t, kind: 'texte', q: p.t, a: p.x, wiki: true, url: p.u }));
  for (const l of wiki) sentences(l.a).slice(0, 12).forEach((s, k) => docs.push({ fact: true, f: features(l.q + ' ' + s, syn), lesson: l, text: s, k }));
  if (conf.perso.base !== false) for (const b of BASE) for (const q of b.q) docs.push({ cls: 'B' + b.id, f: features(q, syn), base: b });
  const vocab = new Set(); for (const l of lessons) for (const w of words((l.q || '') + ' ' + (l.kind === 'fait' || l.kind === 'texte' ? l.a : ''))) if (w.length >= 5) vocab.add(w);
  if (conf.perso.base !== false) for (const b of BASE) for (const w of words(b.q.join(' '))) if (w.length >= 5) vocab.add(w);
  const clsStems = new Map(); for (const d of docs) if (d.cls) { if (!clsStems.has(d.cls)) clsStems.set(d.cls, new Set()); for (const w of d.f.stems) clsStems.get(d.cls).add(w); }
  const df = new Map(); for (const d of docs) for (const i of d.f.idx) df.set(i, (df.get(i) || 0) + 1);
  const idf = (i) => Math.log(1 + (docs.length + 1) / ((df.get(i) || 0) + 1));
  for (const d of docs) { let n = 0; d.w = new Map(d.f.idx.map((i, k) => { const v = d.f.val[k] * idf(i); n += v * v; return [i, v]; })); d.n = Math.sqrt(n) || 1; }
  let net = null, info = { state: 'aucun' };
  if (model && model.net) { try { net = unpackNet(model.net); info = { state: model.hash === trainHash(lessons, conf) ? 'a-jour' : 'ancien', at: model.at, acc: model.acc, version: model.version, classes: model.ids.length - 1 }; } catch (e) { net = null; info = { state: 'illisible' }; } }
  return { conf, lessons, byId, docs, syn, model, net, info, chain: buildChain(lessons), idf, clsStems, vocab, wiki };
}
function search(brain, f, msg) {
  const def = words(msg || '').filter((w) => !STOP.has(w) && !ASK.has(w)).join(' ');
  let n = 0; const q = new Map(f.idx.map((i, k) => { const v = f.val[k] * brain.idf(i); n += v * v; return [i, v]; })); n = Math.sqrt(n) || 1;
  const byCls = new Map(); let fact = null;
  for (const d of brain.docs) {
    let s = 0; for (const [i, v] of q) { const w = d.w.get(i); if (w) s += v * w; } s /= n * d.n;
    if (d.cls) { if (!byCls.has(d.cls) || byCls.get(d.cls).s < s) byCls.set(d.cls, { s, d }); } else { s = s * (0.4 + 0.6 * coverage(f.stems, d.f.stems)) + (d.k === 0 && s > 0.15 ? 0.04 : 0) + (def && s > 0.12 && (' ' + words(d.text).join(' ') + ' ').includes(' ' + def + ' est ') ? 0.1 : 0); if (!fact || s > fact.s) fact = { s, d }; }
  }
  for (const [cls, r] of byCls) { r.cov = coverage(f.stems, brain.clsStems.get(cls)); r.s *= 0.45 + 0.55 * r.cov; }
  return { byCls, fact };
}
const pick = (a, rng) => a[Math.floor(rng() * a.length)];
const pad = (n) => String(n).padStart(2, '0');
export function fill(t, brain, ctx, extra = {}) {
  const now = ctx.now ? new Date(ctx.now) : new Date(), emo = emotionOf(brain, ctx.mood && ctx.mood.id), rng = ctx.rng || Math.random;
  return String(t).replace(/\{([a-z]+)(?::([^}]*))?\}/gi, (all, k, arg) => {
    switch (k.toLowerCase()) {
      case 'nom': return ctx.user || 'toi'; case 'blop': return brain.conf.perso.nom; case 'bio': return brain.conf.perso.bio;
      case 'heure': return `${now.getHours()} h ${pad(now.getMinutes())}`; case 'date': return now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      case 'jour': return now.toLocaleDateString('fr-FR', { weekday: 'long' }); case 'humeur': return emo.id === 'neutre' ? 'tranquille' : (emo.nom || '').toLowerCase();
      case 'question': return extra.question || ''; case 'hasard': return arg ? pick(arg.split('|'), rng) : '';
      case 'calc': { const r = arg && mathSolve(arg, { ...brain.conf.maths, on: true }); return r ? r.text : '?'; }
      default: return all;
    }
  });
}
export const emotionOf = (brain, id) => brain.conf.emotions.find((e) => e.id === id) || brain.conf.emotions.find((e) => e.id === 'neutre') || EMOTIONS[0];
function detectEmotion(brain, msg) {
  const n = ' ' + words(msg).join(' ') + ' '; let best = null, bl = 0;
  for (const e of brain.conf.emotions) for (const m of e.mots || []) { const k = words(m).join(' '); if (k && n.includes(' ' + k + ' ') && k.length > bl) { best = e.id; bl = k.length; } }
  return best;
}
function hoursOk(a, ctx) { const m = /^(\d{1,2})\s*-\s*(\d{1,2})$/.exec(String(a.heures || '').trim()); if (!m) return true; const h = new Date(ctx.now || Date.now()).getHours(), x = +m[1], y = +m[2]; return x <= y ? h >= x && h < y : h >= x || h < y; }
function autoMatch(a, msg, ctx) {
  if (!a || a.on === false || !hoursOk(a, ctx)) return false;
  const n = words(msg).join(' '), motifs = splitLines(a.motif).map((p) => words(p).join(' ')).filter(Boolean);
  switch (a.quand) {
    case 'exact': return motifs.some((p) => n === p);
    case 'commence': return motifs.some((p) => n === p || n.startsWith(p + ' '));
    case 'regex': try { return new RegExp(a.motif, 'i').test(msg); } catch (e) { return false; }
    case 'bienvenue': case 'inconnu': return false;
    default: return motifs.some((p) => (' ' + n + ' ').includes(' ' + p + ' '));
  }
}
// Réponse de Blop. ctx : { user, mood:{id, level}, rng, now, history } (modifié : humeur, prénom retenu).
export function reply(brain, msg, ctx = {}) {
  const rng = ctx.rng || Math.random, conf = brain.conf, P = conf.perso; ctx.rng = rng;
  const out = (text, source, extra = {}) => finish(brain, ctx, msg, { text, source, ...extra });
  msg = String(msg || '').trim().slice(0, 600); if (!msg) return null;
  // 1. automatisations (ordre de priorité)
  const autos = conf.autos.filter((a) => a.quand !== 'bienvenue' && a.quand !== 'inconnu').sort((a, b) => (+b.priorite || 0) - (+a.priorite || 0));
  for (const a of autos) if (autoMatch(a, msg, ctx)) { const rs = (a.reponses || []).filter(Boolean); return out(fill(rs.length ? pick(rs, rng) : '…', brain, ctx, { question: msg }), 'automatisation', { emotion: a.emotion || '', strong: !!a.emotion, buttons: (a.boutons || []).filter(Boolean), auto: a.nom || 'règle' }); }
  // 2. mémoire : prénom
  const nm = /(?:je m appelle|mon (?:prenom|nom) (?:c est|est)|appelle moi)\s+([a-z][a-z0-9]{1,20})/.exec(norm(msg));
  if (nm) { const raw = msg.match(new RegExp(nm[1].replace(/[^a-z0-9]/g, ''), 'i')); ctx.user = raw ? raw[0][0].toUpperCase() + raw[0].slice(1) : nm[1]; return out(`Enchanté ${ctx.user} ! Je retiens ton prénom.`, 'mémoire', { emotion: 'joie' }); }
  // 3. maths
  if (conf.maths.on) {
    const r = mathSolve(msg, conf.maths);
    if (r) { const plain = typeof r.value === 'number' && /^[−\d\s ,]+$/.test(r.text); return out(plain ? `${pick(['Ça fait', 'Résultat :', 'Facile :', 'Alors…'], rng)} ${r.text}` : r.text, 'maths', { emotion: plain ? '' : 'malice', steps: P.etapesMaths !== false && conf.maths.etapes !== false ? r.steps : [] }); }
  }
  // 4. savoir : réseau entraîné (GitHub) + recherche directe dans les leçons (apprentissage instantané)
  const fixed = words(msg).map((w) => (w.length < 5 || brain.vocab.has(w) ? w : [...brain.vocab].find((v) => lev1(w, v)) || w)).join(' ');
  const f = features(fixed, brain.syn), S = search(brain, f, fixed), thr = 0.3 + 0.25 * (+P.precision || 0.5);
  let best = null;
  for (const [cls, r] of S.byCls) { const s = r.s + (cls[0] === 'L' ? 0.04 : 0); if (!best || s > best.s) best = { cls, s, d: r.d, how: 'recherche' }; }
  if (brain.net) {
    const { p } = forward(brain.net, f); let b = 0; for (let c = 1; c < p.length; c++) if (p[c] > p[b]) b = c;
    const id = brain.model.ids[b], sup = S.byCls.get(id), exists = id !== '_' && (id[0] === 'B' ? BASE.some((x) => 'B' + x.id === id) && P.base !== false : brain.byId.has(id.slice(1)));
    if (exists && sup && sup.cov >= 0.5 && ((p[b] >= 0.6 && sup.s >= 0.12) || (p[b] >= 0.9 && sup.s >= 0.06))) {
      const s = Math.max(sup.s, Math.min(0.95, p[b] * 0.8 + sup.s * 0.4));
      if (!best || s >= best.s - 0.05) best = { cls: id, s, d: sup.d, how: 'réseau', p: p[b] };
    }
  }
  const factOk = S.fact && S.fact.s >= thr * 0.85;
  if (best && best.s >= thr && !(factOk && S.fact.s > best.s + 0.1)) {
    if (best.cls[0] === 'L') { const l = brain.byId.get(best.cls.slice(1)), as = answers(l.a); return out(fill(pick(as.length ? as : ['…'], rng), brain, ctx, { question: msg }), 'leçon', { emotion: l.emotion || '', strong: !!l.emotion, lessonId: l.id, conf: best.s, how: best.how, p: best.p }); }
    const b = BASE.find((x) => 'B' + x.id === best.cls); return out(fill(pick(b.a, rng), brain, ctx, { question: msg }), 'base', { emotion: b.emo, conf: best.s, how: best.how, p: best.p, baseId: b.id });
  }
  if (factOk) { const l = S.fact.d.lesson; if (l.wiki) return out((S.fact.s < thr ? 'D\'après ce que j\'ai étudié : ' : '') + S.fact.d.text, 'savoir', { emotion: '', wiki: l.q, conf: S.fact.s, how: 'recherche' }); return out((S.fact.s < thr ? pick(['Je crois que… ', 'Si j\'ai bien retenu : ', 'D\'après ce que j\'ai lu : '], rng) : '') + S.fact.d.text, 'savoir', { emotion: l.emotion || '', lessonId: l.id, conf: S.fact.s, how: 'recherche' }); }
  // 5. rêverie
  if ((+P.creativite || 0) > 0 && rng() < +P.creativite * 1.5) { const d = dream(brain.chain, f.stems, rng); if (d) return out(`${pick(['Hmm… ça me fait penser à ça : ', 'Je ne suis pas sûr, mais… ', 'Laisse-moi rêver un peu : '], rng)}« ${d} »`, 'rêverie', { emotion: 'malice' }); }
  // 6. inconnu
  const ia = conf.autos.find((a) => a.on !== false && a.quand === 'inconnu' && (a.reponses || []).some(Boolean) && hoursOk(a, ctx));
  const t = ia ? pick(ia.reponses.filter(Boolean), rng) : pick(P.inconnu && P.inconnu.length ? P.inconnu : PERSO.inconnu, rng);
  return out(fill(t, brain, ctx, { question: msg }), 'inconnu', { emotion: ia && ia.emotion ? ia.emotion : '', unknown: true, buttons: ia ? (ia.boutons || []).filter(Boolean) : [] });
}
export function welcome(brain, ctx = {}) {
  const rng = ctx.rng || Math.random; ctx.rng = rng;
  const a = brain.conf.autos.find((x) => x.on !== false && x.quand === 'bienvenue' && (x.reponses || []).some(Boolean) && hoursOk(x, ctx));
  return finish(brain, ctx, '', { text: fill(a ? pick(a.reponses.filter(Boolean), rng) : brain.conf.perso.salut, brain, ctx), source: a ? 'automatisation' : 'accueil', emotion: a && a.emotion ? a.emotion : 'joie', buttons: a ? (a.boutons || []).filter(Boolean) : [] }, true);
}
function finish(brain, ctx, msg, r, quiet) {
  const P = brain.conf.perso, rng = ctx.rng, det = msg && detectEmotion(brain, msg); let id = (r.strong && r.emotion) || det || r.emotion || '';
  if (r.unknown && det && det !== 'neutre') { const de = emotionOf(brain, det); if ((de.phrases || []).length) r = { ...r, text: pick(de.phrases, rng), reaction: true }; }
  const prev = ctx.mood || { id: 'neutre', level: 0 };
  if (id && brain.conf.emotions.some((e) => e.id === id)) ctx.mood = { id, level: Math.min(1, (prev.id === id ? prev.level : 0) + 0.6) };
  else { const lv = prev.level * 0.5; ctx.mood = lv < 0.25 ? { id: 'neutre', level: 0 } : { id: prev.id, level: lv }; }
  const e = emotionOf(brain, ctx.mood.id); let text = r.text;
  if (!quiet && r.source !== 'maths' && e.id !== 'neutre' && (e.phrases || []).length && rng() < (+P.expressivite || 0) * ctx.mood.level) text = pick(e.phrases, rng) + ' ' + text;
  if (r.reaction) text = r.text;
  if ((+P.emojis || 0) > 0 && e.emoji && e.id !== 'neutre' && r.source !== 'maths' && rng() < (+P.emojis >= 2 ? 0.9 : 0.4) && !text.includes(e.emoji)) text += ' ' + e.emoji;
  return { ...r, text, emotion: e.id, mood: { ...ctx.mood } };
}

/* ============================== IA complète (modèle de langage) ============================== */
// Ce que Blop sait déjà sur la question : leçons proches et passages de savoir, donnés au modèle comme contexte.
export function knowledgeFor(brain, msg, max = 4) {
  const fixed = words(msg).map((w) => (w.length < 5 || brain.vocab.has(w) ? w : [...brain.vocab].find((v) => lev1(w, v)) || w)).join(' ');
  const f = features(fixed, brain.syn), q = new Map(f.idx.map((i, k) => [i, f.val[k] * brain.idf(i)])); let n = 0; for (const v of q.values()) n += v * v; n = Math.sqrt(n) || 1;
  const hits = new Map();
  for (const d of brain.docs) {
    if (d.base) continue; let s = 0; for (const [i, v] of q) { const w = d.w.get(i); if (w) s += v * w; } s = (s / (n * d.n)) * (0.4 + 0.6 * coverage(f.stems, d.f.stems));
    const key = d.lesson.id; if (s < 0.16 || (hits.has(key) && hits.get(key).s >= s)) continue; hits.set(key, { s, d });
  }
  return [...hits.values()].sort((a, b) => b.s - a.s).slice(0, max).map(({ s, d }) => {
    const l = d.lesson;
    if (d.cls) return { s, id: l.id, title: splitLines(l.q)[0], text: answers(l.a).map((a) => fill(a, brain, {})).join(' / ').slice(0, 600), qa: true };
    return { s, id: l.id, title: l.wiki ? l.q : splitLines(l.q)[0] || '', text: String(l.a).slice(0, l.wiki ? 1400 : 900), wiki: !!l.wiki };
  });
}
// Mots utiles d'une question (pour chercher sur Wikipédia).
export function topicOf(msg) {
  const w = String(msg || '').replace(/[?!.,;:«»"]/g, ' ').replace(/\s+/g, ' ').trim();
  const cut = w.replace(/^(?:(?:dis|explique|parle|raconte)[- ]?(?:moi)?|(?:est[- ]ce que )?(?:tu (?:sais|connais|peux)(?: me dire)?)|c'?\s?est quoi|qu'?\s?est[- ]ce que?(?: c'?est| sont)?|qui (?:est|était|sont|a (?:inventé|créé|découvert|écrit|fait))|quel(?:le)?s? (?:est|sont|était)|que|quoi|pourquoi|comment|combien|où|quand)(?:\s+|$)/i, '');
  const t = cut.replace(/^(?:(?:le|la|les|un|une|des|du|de la|de|l'|d'|ce que c'est|ce qu'est|sur)\s*)+/i, '').replace(/\s+(?:simplement|rapidement|en bref|en (?:quelques|deux|trois) mots|en détail|stp|svp|s'il te pla[iî]t|pour un enfant|pour les nuls)\b.*$/i, '').trim();
  return t || w;
}
export const SMALLTALK = new Set(['salut', 'cava', 'merci', 'aurevoir', 'oui', 'non', 'humeur', 'blague']);
// La question appelle-t-elle des connaissances (et donc une recherche) ?
export function wantsFacts(msg) {
  const n = ' ' + words(msg).join(' ') + ' ', content = words(msg).filter((w) => !STOP.has(w) && !ASK.has(w) && w.length > 2);
  if (!content.length) return false;
  return /\b(qui|quoi|quel|quelle|quels|quelles|pourquoi|comment|combien|ou|quand|explique|definition|definis|parle|raconte|histoire|c est quoi|qu est ce)\b/.test(n) || /\?\s*$/.test(msg) || content.length >= 4;
}
// Consignes données au modèle : personnalité, humeur, savoir de l'admin.
export function systemPrompt(brain, ctx = {}, know = [], extra = []) {
  const c = brain.conf, P = c.perso, ia = c.ia || IA, e = emotionOf(brain, ctx.mood && ctx.mood.id), now = ctx.now ? new Date(ctx.now) : new Date();
  const lines = [
    `Tu es ${P.nom}, une IA. ${P.bio}`,
    `Tu parles français, tu tutoies, ton ton est chaleureux, vif et clair. Tu réponds directement à la question, sans te présenter ni répéter ton nom, sans formule d'introduction.`,
    `Sois juste et précis. Si tu ne sais pas ou si tu n'es pas sûr, dis-le simplement au lieu d'inventer.`,
    `Réponses courtes (2 à 5 phrases) sauf si on te demande plus de détails, une liste, un texte ou du code.${(+P.emojis || 0) === 0 ? ' N\'utilise pas d\'émojis.' : (+P.emojis >= 2 ? ' Tu peux mettre quelques émojis.' : ' Un émoji de temps en temps, pas plus.')}`,
    `Mise en forme : Markdown simple (gras, listes, tableaux). Formules mathématiques en LaTeX : $…$ dans le texte, $$…$$ seules sur leur ligne.`,
    `Nous sommes le ${now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, il est ${now.getHours()} h ${pad(now.getMinutes())}.`,
  ];
  if (ctx.user) lines.push(`La personne s'appelle ${ctx.user}.`);
  if (e.id !== 'neutre') lines.push(`Ton humeur du moment : ${(e.nom || e.id).toLowerCase()}. Laisse-la transparaître un peu.`);
  if (ia.consignes) lines.push(String(ia.consignes).slice(0, 2000));
  if (ia.miennes) lines.push('Consignes de la personne qui te parle (elle a personnalisé son Blop) :\n' + String(ia.miennes).slice(0, 1500));
  const k = know.filter((x) => x.qa);
  if (k.length) lines.push('Ce que ton créateur t\'a appris (c\'est la vérité, utilise-le en priorité, reformule naturellement) :\n' + k.map((x) => `- « ${x.title} » → ${x.text}`).join('\n'));
  const f = [...know.filter((x) => !x.qa), ...extra];
  if (f.length) lines.push('Informations utiles (sers-t\'en si elles répondent à la question, sans les citer mot pour mot ni dire « selon le texte ») :\n' + f.map((x) => `[${x.title}] ${x.text}`).join('\n'));
  return lines.join('\n');
}
// Humeur après une réponse du modèle : émotion lue dans la question puis dans la réponse.
export function settle(brain, ctx, msg, text) {
  const c2 = { ...ctx, rng: ctx.rng || Math.random };
  finish(brain, c2, msg, { text, source: 'ia', emotion: detectEmotion(brain, text) || '' }, true);
  ctx.mood = c2.mood; return { emotion: c2.mood.id, mood: { ...c2.mood } };
}
