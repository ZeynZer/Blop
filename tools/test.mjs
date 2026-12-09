// Tests de Blop (maths, compréhension, émotions, automatisations, réseau) : node tools/test.mjs
import assert from 'node:assert/strict';
import { solve } from '../js/math.js';
import * as B from '../js/core.js';
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const S = (q) => (solve(q) || {}).text;
ok(S('combien font 12 fois 7 ?') === '84', 'fois'); ok(S('2+3*4') === '14', 'priorités'); ok(S('(2+3)*4') === '20', 'parenthèses');
ok(S('2^10') === '1 024', 'puissance'); ok(S('racine carrée de 144') === '12', 'racine'); ok(S('15% de 80') === '12', 'pourcentage');
ok(S('résous 2x + 3 = 7') === 'x = 2', 'équation'); ok(S('x^2 - 5x + 6 = 0') === 'x = 2 ou x = 3', 'second degré');
ok(S('convertis 3 km en m') === '3 km = 3 000 m', 'conversion'); ok(S('100 degrés fahrenheit en celsius') === '100 °F = 37,78 °C', 'température');
ok(S('5!') === '120', 'factorielle'); ok(/^Oui/.test(S('97 est-il premier ?')), 'premier'); ok(S('décompose 360') === '360 = 2^3 × 3^2 × 5', 'décomposition');
ok(S('pgcd de 12 et 18') === 'PGCD(12, 18) = 6', 'pgcd'); ok(S('sin 30 degrés') === '0,5', 'degrés'); ok(S('combien fait 3,5 plus 1,25') === '4,75', 'virgule');
ok(solve('bonjour ça va') === null && solve('j\'ai 12 ans') === null, 'pas des maths'); ok(/^Vrai/.test(S('2 + 2 = 4')), 'égalité');
ok(solve('sin 1', { fonctions: false }).text.includes('désactivées') && solve('12 * 7', { on: false }) === null, 'réglages maths');
const lessons = [
  { id: 1, kind: 'qa', q: 'c est quoi critical\nparle moi de critical', a: 'Critical est un jeu de fusion d\'astres.', emotion: 'joie' },
  { id: 2, kind: 'qa', q: 'quel est ton plat prefere', a: 'Les pâtes.\n---\nLa gelée.', emotion: '' },
  { id: 3, kind: 'texte', q: '', a: 'Les comètes viennent du nuage de Oort. Un trou noir est une région où rien ne s\'échappe. Le Soleil est une étoile.' },
];
const conf = B.fillConf({ autos: [{ nom: 'promo', quand: 'contient', motif: 'promo', reponses: ['Promo pour {nom} !'], emotion: 'amour', boutons: ['Voir'] }, { quand: 'inconnu', reponses: ['Mystère…'] }], perso: { creativite: 0, expressivite: 0, emojis: 0 } });
const t = B.train(lessons, conf, { ms: 4000, seed: 3 });
ok(t.acc > 0.85, 'réseau : précision ' + t.acc);
const model = { net: B.packNet(t.net), ids: t.ids, hash: B.trainHash(lessons, conf), acc: t.acc };
const back = B.unpackNet(JSON.parse(JSON.stringify(model.net))); ok(back.W1.length === B.DIM * back.H && back.C === t.ids.length, 'format publié');
const brain = B.createBrain({ conf, lessons, model: JSON.parse(JSON.stringify(model)) }), ctx = { rng: B.rngOf(1) };
ok(brain.info.state === 'a-jour', 'modèle à jour');
const R = (q) => B.reply(brain, q, ctx);
let r = R('je m\'appelle Zeyn'); ok(r.source === 'mémoire' && ctx.user === 'Zeyn', 'prénom');
r = R('il y a une promo ?'); ok(r.source === 'automatisation' && r.text === 'Promo pour Zeyn !' && r.emotion === 'amour' && r.buttons[0] === 'Voir', 'automatisation');
r = R('c koi critikal'); ok(r.source === 'leçon' && r.lessonId === 1 && r.emotion === 'joie', 'leçon avec fautes : ' + JSON.stringify(r));
r = R('ton plat préféré ?'); ok(r.source === 'leçon' && ['Les pâtes.', 'La gelée.'].includes(r.text), 'réponses au choix');
r = R('c\'est quoi un trou noir'); ok(r.source === 'savoir' && /trou noir est une région/.test(r.text), 'texte lu : ' + r.text);
r = R('combien font 6 fois 7'); ok(r.source === 'maths' && /42$/.test(r.text), 'maths');
r = R('quelle est la capitale du pérou'); ok(r.source === 'inconnu' && r.text === 'Mystère…', 'inconnu personnalisé : ' + JSON.stringify(r));
r = R('tu es nul'); ok(r.emotion === 'colere', 'émotion détectée');
r = R('salut'); ok(r.source === 'base', 'bavardage de base');
const b2 = B.createBrain({ conf, lessons: [...lessons, { id: 4, kind: 'qa', q: 'tu aimes la musique', a: 'J\'adore le synthé.' }], model });
ok(b2.info.state === 'ancien' && B.reply(b2, 'est ce que tu aimes la musique', { rng: B.rngOf(2) }).lessonId === 4, 'leçon toute neuve comprise sans réentraînement');
// IA complète : contexte donné au modèle, savoir étudié seul
const sav = { pages: [{ t: 'Imprimerie', x: 'L\'imprimerie est un ensemble de techniques permettant la reproduction en grande quantité d\'écrits. Gutenberg l\'a perfectionnée vers 1450.' }] };
const b3 = B.createBrain({ conf, lessons, model, savoir: sav });
r = B.reply(b3, 'c\'est quoi l\'imprimerie ?', { rng: B.rngOf(3) }); ok(r.source === 'savoir' && r.wiki === 'Imprimerie', 'savoir Wikipédia dans le cerveau rapide : ' + JSON.stringify(r));
let k = B.knowledgeFor(b3, 'parle moi de critical'); ok(k[0] && k[0].qa && k[0].id === 1, 'contexte : leçon trouvée');
k = B.knowledgeFor(b3, 'qui a perfectionné l\'imprimerie'); ok(k.some((x) => x.wiki && x.title === 'Imprimerie'), 'contexte : savoir trouvé');
ok(B.knowledgeFor(b3, 'salut').length === 0, 'pas de contexte pour le bavardage');
ok(B.topicOf('Qui a inventé l\'imprimerie ?') === 'imprimerie' && B.topicOf('Explique-moi la photosynthèse') === 'photosynthèse' && B.topicOf('c\'est quoi un trou noir') === 'trou noir' && B.topicOf('Explique-moi la photosynthèse simplement.') === 'photosynthèse', 'sujet d\'une question');
ok(B.wantsFacts('pourquoi le ciel est bleu') && !B.wantsFacts('salut') && !B.wantsFacts('merci beaucoup'), 'question de connaissances');
const sp = B.systemPrompt(b3, { user: 'Zeyn', mood: { id: 'joie', level: 0.6 } }, B.knowledgeFor(b3, 'parle moi de critical'), [{ title: 'Wiki', text: 'abc' }]);
ok(sp.includes('Tu es Blop') && sp.includes('Zeyn') && sp.includes('joie') && sp.includes('fusion d\'astres') && sp.includes('[Wiki] abc') && sp.includes('N\'utilise pas d\'émojis'), 'consignes du modèle');
ok(B.fillConf({}).ia.on === true && B.fillConf({ ia: { modele: 'leger' } }).ia.wiki === true, 'réglages IA par défaut');
const c4 = { mood: { id: 'neutre', level: 0 } }; B.settle(b3, c4, 'merci', 'Avec plaisir !'); ok(c4.mood.id === 'joie', 'humeur après le modèle');
const { clean } = await import('../js/llm.js');
ok(clean('<think>hmm</think>Salut ! Je suis Blop, une IA gélatineuse. Voici la réponse.', 'Blop') === 'Voici la réponse.', 'nettoyage du texte produit');
// Mon Blop : seules les différences sont gardées, le reste suit l'admin
const base = B.fillConf({ perso: { nom: 'Blop', bio: 'Admin' }, look: { c1: '#111111' }, ia: { consignes: 'Admin dit', temperature: 0.4 } });
const work = JSON.parse(JSON.stringify(base)); work.perso.nom = 'Gloop'; work.look.c2 = '#222222'; work.ia.miennes = 'Appelle-moi Capitaine'; work.ia.consignes = 'piraté';
const d = B.diffMine(base, work);
ok(d.perso.nom === 'Gloop' && !('bio' in d.perso) && d.look.c2 === '#222222' && !('c1' in d.look) && d.ia.miennes && !('consignes' in d.ia) && !d.emotions, 'différences du visiteur');
const base2 = B.fillConf({ ...base, perso: { ...base.perso, bio: 'Nouvelle bio' } }), mine = B.mergeMine(base2, d);
ok(mine.perso.nom === 'Gloop' && mine.perso.bio === 'Nouvelle bio' && mine.ia.consignes === 'Admin dit' && mine.look.c1 === '#111111', 'fusion avec le Blop de l\'admin');
ok(B.systemPrompt(B.createBrain({ conf: mine, lessons: [] }), {}).includes('Capitaine') && B.systemPrompt(B.createBrain({ conf: mine, lessons: [] }), {}).includes('Tu es Gloop'), 'consignes du visiteur');
ok(B.mergeMine(base, { ia: { on: false, serveur: false } }).ia.serveur === true, 'le visiteur ne touche pas aux réglages serveur');
console.log(`Blop : ${n} vérifications OK`);
