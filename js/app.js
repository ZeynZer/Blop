// Blop — application de discussion (style épuré). Tout le « cerveau » tourne dans le navigateur (js/core.js) :
// leçons et réglages lus sur Supabase, réseau de neurones entraîné sur GitHub (model/model.json).
import { createBrain, reply, welcome, fillConf, emotionOf, rngOf, knowledgeFor, systemPrompt, wantsFacts, topicOf, settle, SMALLTALK, mergeMine, diffMine } from './core.js';
import * as LLM from './llm.js';
import { md, renderMath } from './md.js';
import { drawBlop, BlopView } from './face.js';
import * as API from './api.js';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const $ = (s) => document.querySelector(s);
const make = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ICON = {
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/></svg>',
  ok: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  fix: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>',
  studio: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  brush: '<svg viewBox="0 0 24 24"><path d="M14.5 4.5l5 5L10 19H5v-5z"/><path d="M12.5 6.5l5 5"/></svg>',
  key: '<svg viewBox="0 0 24 24"><circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l2 2M14 9l2 2"/></svg>',
};
const SUGG = [['Qui es-tu ?', 'et que sais-tu faire'], ['Résous 2x + 3 = 7', 'avec les étapes'], ['Raconte une blague', 'pour sourire'], ['Combien font 15 % de 80 ?', 'calcul rapide']];

/* ---------- état ---------- */
const S = { base: fillConf({}), conf: fillConf({}), lessons: [], model: null, savoir: null, brain: null, chats: [], cur: null, busy: false, gen: false, misses: 0 };
const CHATS = 'blop.chats.v1';
const loadChats = () => { try { const c = JSON.parse(localStorage.getItem(CHATS)); return Array.isArray(c) ? c : []; } catch (e) { return []; } };
const saveChats = () => { try { localStorage.setItem(CHATS, JSON.stringify(S.chats.filter((c) => c.msgs.length).slice(0, 60))); } catch (e) { /* plein */ } };
// Mon Blop : réglages du visiteur, sur son appareil seulement. L'admin, lui, voit et règle le Blop d'origine.
const MINE = 'blop.mine.v1';
const loadMine = () => { try { const m = JSON.parse(localStorage.getItem(MINE)); return m && typeof m === 'object' ? m : null; } catch (e) { return null; } };
function applyConf() { const m = API.isAdmin() ? null : loadMine(); S.conf = m ? mergeMine(S.base, m) : S.base; }
function setBase(c) { S.base = fillConf(c); applyConf(); }
const current = () => S.chats.find((c) => c.id === S.cur);
function rebuild() { S.brain = createBrain({ conf: S.conf, lessons: S.lessons, model: S.model, savoir: S.savoir }); paintState(); paintBrand(); }

/* ---------- petits outils ---------- */
let toastT = 0;
export function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2200); }
function paintAvatar(cv, emoId, px) { const d = Math.min(3, devicePixelRatio || 1); cv.width = cv.height = Math.round(px * d); const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); drawBlop(x, px, S.conf.look, emotionOf(S.brain, emoId), 1.2, {}); }
function paintBrand() { paintAvatar($('#brand-av'), 'neutre', 28); $('#brand span').textContent = S.conf.perso.nom; $('#title b').textContent = S.conf.perso.nom; $('#input').placeholder = `Message à ${S.conf.perso.nom}`; document.title = S.conf.perso.nom; }
function paintState() {
  const el = $('#state'), L = LLM.L, on = S.conf.ia.on !== false, web = S.conf.ia.serveur !== false && LLM.C.state === 'ok';
  el.className = ''; el.textContent = web ? 'IA en ligne' : !on ? '' : L.state === 'ready' ? 'IA complète' : L.state === 'loading' ? `Chargement ${pct()}` : L.state === 'error' ? 'Mode rapide' : '';
  if (web) el.className = 'ok';
  if (on && L.state === 'loading') el.className = 'busy'; if (on && L.state === 'ready') el.className = 'ok';
}
const pct = () => (LLM.L.total ? Math.min(99, Math.floor((LLM.L.loaded / LLM.L.total) * 100)) + ' %' : '…');

/* ---------- barre latérale ---------- */
function paintChats() {
  const nav = $('#chats'); nav.textContent = '';
  const now = Date.now(), groups = [['Aujourd\'hui', (a) => now - a < 864e5], ['7 derniers jours', (a) => now - a < 6048e5], ['Plus ancien', () => true]], used = new Set();
  for (const [name, test] of groups) {
    const list = S.chats.filter((c) => c.msgs.length && !used.has(c.id) && test(c.at)); if (!list.length) continue;
    nav.append(make('h6', '', name));
    for (const c of list) {
      used.add(c.id); const b = make('div', 'chat' + (c.id === S.cur ? ' on' : ''), `<span>${esc(c.title || 'Discussion')}</span>`); b.setAttribute('role', 'button'); b.tabIndex = 0;
      const del = make('button', 'del', ICON.trash); del.setAttribute('aria-label', 'Supprimer');
      del.addEventListener('click', (e) => { e.stopPropagation(); S.chats = S.chats.filter((x) => x !== c); saveChats(); if (S.cur === c.id) newChat(); else paintChats(); });
      b.append(del); b.addEventListener('click', () => { S.cur = c.id; closeSide(); paintThread(); paintChats(); }); nav.append(b);
    }
  }
  const acc = $('#account'); acc.textContent = '';
  if (API.isAdmin()) {
    const st = make('button', 'side-btn', `${ICON.studio}<span>Studio</span>${S.misses ? `<span class="badge">${S.misses}</span>` : '<small>admin</small>'}`);
    st.addEventListener('click', openStudio); acc.append(st);
  } else {
    const me = make('button', 'side-btn', `${ICON.brush}<span>Personnaliser ${esc(S.conf.perso.nom)}</span>`); me.addEventListener('click', openMine);
    const lg = make('button', 'side-btn', `${ICON.key}<span>Administration</span>`); lg.addEventListener('click', loginSheet); acc.append(me, lg);
  }
}
const openSide = () => $('#app').classList.add('open'), closeSide = () => $('#app').classList.remove('open');

/* ---------- discussion ---------- */
function newChat() {
  const c = { id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title: '', at: Date.now(), msgs: [], ctx: { mood: { id: 'neutre', level: 0 } } };
  S.chats.unshift(c); S.cur = c.id; closeSide(); paintThread(); paintChats(); setTimeout(() => $('#input').focus(), 50);
}
let heroView = null;
function paintThread() {
  const th = $('#thread'), c = current(); th.textContent = ''; if (heroView) { heroView.destroy(); heroView = null; }
  if (!c || !c.msgs.length) {
    const e = make('div', 'empty'), cv = make('canvas'); e.append(cv);
    const w = welcome(S.brain, { mood: { id: 'neutre', level: 0 }, rng: rngOf(Date.now() >>> 10) });
    e.append(make('h1', '', 'Que puis-je faire pour toi ?'), make('p', '', esc(w.text)));
    const g = make('div', 'sugg'); for (const [a, b] of (Array.isArray(S.conf.perso.suggestions) && S.conf.perso.suggestions.length ? S.conf.perso.suggestions.map((s) => [s, '']) : SUGG)) { const x = make('button', '', `<b>${esc(a)}</b>${b ? `<span>${esc(b)}</span>` : ''}`); x.addEventListener('click', () => send(a)); g.append(x); }
    e.append(g); const card = brainCard(); if (card) e.append(card); th.append(e); heroView = new BlopView(cv); heroView.set(S.conf.look, emotionOf(S.brain, w.emotion || 'joie')); return;
  }
  const col = make('div', 'col'); th.append(col);
  c.msgs.forEach((m, i) => col.append(msgEl(m, i === c.msgs.length - 1)));
  th.scrollTop = th.scrollHeight;
}
function msgEl(m, last) {
  if (m.who === 'me') { const d = make('div', 'msg me'); d.append(make('div', 'txt', esc(m.text))); return d; }
  const d = make('div', 'msg it'), cv = make('canvas', 'av'), body = make('div', 'body'); paintAvatar(cv, m.emo, 30);
  const txt = make('div', 'txt', m.who === 'me' ? esc(m.text) : md(m.text)); body.append(txt); if (m.who !== 'me') renderMath(txt);
  if (m.steps && m.steps.length) body.append(make('ol', 'steps', m.steps.map((s) => `<li>${esc(s)}</li>`).join('')));
  if (last && m.buttons && m.buttons.length) { const q = make('div', 'qr'); for (const b of m.buttons) { const x = make('button', '', esc(b)); x.addEventListener('click', () => send(b)); q.append(x); } body.append(q); }
  body.append(acts(m, body)); d.append(cv, body); return d;
}
const SRC = { ia: 'IA', leçon: 'leçon', savoir: 'savoir', base: 'bavardage', maths: 'maths', automatisation: 'automatisation', mémoire: 'mémoire', rêverie: 'rêverie', inconnu: 'ne sait pas', accueil: 'accueil' };
function acts(m, body) {
  const a = make('div', 'acts'), cp = make('button', '', ICON.copy); cp.title = 'Copier';
  cp.addEventListener('click', async () => { try { await navigator.clipboard.writeText(m.text); cp.innerHTML = ICON.ok; setTimeout(() => (cp.innerHTML = ICON.copy), 1500); } catch (e) { toast('Copie impossible'); } });
  a.append(cp);
  if (m.wiki) { const w = make('a', 'src', `Wikipédia · ${esc(m.wiki)}`); w.href = 'https://fr.wikipedia.org/wiki/' + encodeURIComponent(m.wiki.replace(/ /g, '_')); w.target = '_blank'; w.rel = 'noopener'; a.append(w); }
  if (API.isAdmin() && m.q) {
    const fx = make('button', '', `${ICON.fix}<span>${m.src === 'inconnu' ? 'Lui apprendre' : 'Corriger'}</span>`); fx.style.display = 'flex';
    fx.addEventListener('click', () => teachInline(body, m)); a.append(fx);
    a.append(make('span', 'meta', esc(`${SRC[m.src] || m.src}${m.where ? ' ' + m.where : ''}${m.lessonId ? ' #' + m.lessonId : ''}${m.how === 'réseau' ? ` · réseau ${Math.round((m.p || 0) * 100)} %` : m.how === 'recherche' ? ` · ${Math.round((m.conf || 0) * 100)} %` : ''}`)));
  }
  return a;
}
function teachInline(body, m) {
  if (body.querySelector('.teach')) return;
  const f = make('div', 'teach'), ta = make('textarea'); ta.placeholder = 'La bonne réponse…';
  f.append(make('b', '', `Quand on me dit « ${esc(m.q)} »`), ta);
  const r = make('div', 'row-btns'), ok = make('button', 'btn pri', 'Retenir'), no = make('button', 'btn', 'Annuler'); r.append(no, ok); f.append(r); body.append(f); ta.focus();
  no.addEventListener('click', () => f.remove());
  ok.addEventListener('click', async () => {
    const a = ta.value.trim(); if (!a) return toast('Écris la réponse'); ok.disabled = true;
    const kind = m.src === 'inconnu' ? 'qa' : 'correction';
    try { const id = await API.admin('blop_teach', { p_id: null, p_kind: kind, p_q: m.q, p_a: a, p_tags: m.lessonId ? 'corrige #' + m.lessonId : '', p_emotion: '' });
      S.lessons.push({ id: +id, kind, q: m.q, a, tags: '', emotion: '' }); rebuild(); f.remove(); toast('Retenu ! Il le sait déjà.');
    } catch (e) { ok.disabled = false; toast(e.message); }
  });
}
// Réponses gardées telles quelles même avec l'IA complète : règles, calculs exacts, prénom, leçons sûres, heure et date.
const keep = (r) => ['automatisation', 'mémoire', 'maths'].includes(r.source) || (r.source === 'leçon' && (r.how === 'réseau' ? r.p >= 0.85 : r.conf >= 0.6)) || (r.source === 'base' && ['heure', 'date'].includes(r.baseId));
function sendBtn() { const b = $('#send'); b.classList.toggle('stop', S.gen); b.innerHTML = S.gen ? ICON.stop : ICON.up; b.setAttribute('aria-label', S.gen ? 'Arrêter' : 'Envoyer'); b.disabled = !S.gen && (!$('#input').value.trim() || S.busy); }
async function send(text) {
  text = String(text || '').trim(); if (!text || S.busy) return;
  let c = current(); if (!c) { newChat(); c = current(); }
  const inp = $('#input'); inp.value = ''; grow(); $('#send').disabled = true;
  if (!c.msgs.length) { c.title = text.slice(0, 48); }
  const hist = c.msgs.slice(-8);
  c.msgs.push({ who: 'me', text }); c.at = Date.now(); paintThread(); paintChats();
  S.busy = true; const col = $('#thread .col'), tp = make('div', 'msg it'), cv = make('canvas', 'av'); paintAvatar(cv, c.ctx.mood && c.ctx.mood.id, 30);
  const bd = make('div', 'body'); bd.append(make('div', 'typing', '<i></i><i></i><i></i>')); tp.append(cv, bd); tp.classList.add('anim'); col.append(tp); const mine = col.lastElementChild.previousElementSibling; if (mine) mine.classList.add('anim'); $('#thread').scrollTop = 1e9;
  const ctx = { ...c.ctx, rng: Math.random }, r = reply(S.brain, text, ctx); delete ctx.rng;
  let m = null;
  if (!keep(r) && (LLM.cloudUsable(S.conf.ia) || (S.conf.ia.on !== false && LLM.ready()))) m = await think(c, text, hist, tp, col, r);
  if (!m) {
    c.ctx = ctx; await new Promise((ok) => setTimeout(ok, 380 + Math.min(700, r.text.length * 6)));
    if (r.unknown && !API.isAdmin()) API.miss(text);
    m = { who: 'it', text: r.text, emo: r.emotion, src: r.source, steps: r.steps, buttons: r.buttons, q: text, lessonId: r.lessonId, how: r.how, p: r.p, conf: r.conf, wiki: r.wiki };
    // la réponse s'écrit mot à mot
    tp.remove(); const el = msgEl({ ...m, text: '', steps: [], buttons: [] }, false); el.classList.add('anim'); col.append(el); const tx = el.querySelector('.txt'), words = r.text.split(/(\s+)/);
    let i = 0; await new Promise((done) => { const tick = () => { i += 2; tx.textContent = words.slice(0, i).join(''); tx.append(make('span', 'caret')); $('#thread').scrollTop = 1e9; if (i < words.length) setTimeout(tick, 22); else done(); }; tick(); });
  }
  c.msgs.push(m); saveChats(); S.busy = false; paintThread(); sendBtn();
}
// Réponse du vrai modèle de langage : contexte (personnalité, humeur, leçons, Wikipédia), puis écriture en direct.
async function think(c, text, hist, tp, col, r) {
  const ia = S.conf.ia, know = knowledgeFor(S.brain, text); let extra = [];
  const facts = wantsFacts(text) && !(r.source === 'base' && SMALLTALK.has(r.baseId));
  if (ia.wiki !== false && facts && !know.some((k) => k.s >= 0.45)) { extra = await LLM.wiki(topicOf(text)); if (extra.length) API.seen(extra[0].title); }
  if (facts && !know.length && !extra.length && !API.isAdmin()) API.miss(text);
  const messages = [{ role: 'system', content: systemPrompt(S.brain, c.ctx, know, extra) }];
  for (const h of hist) if (h.text) messages.push({ role: h.who === 'me' ? 'user' : 'assistant', content: h.text.slice(0, 1500) });
  messages.push({ role: 'user', content: text });
  let raw = '', el = null, tx = null, frame = 0;
  const paint = () => { frame = 0; if (!el) { tp.remove(); el = msgEl({ who: 'it', text: '', emo: c.ctx.mood && c.ctx.mood.id, src: 'ia' }, false); el.classList.add('anim'); col.append(el); tx = el.querySelector('.txt'); }
    tx.innerHTML = md(LLM.clean(raw, S.conf.perso.nom)); renderMath(tx); tx.append(make('span', 'caret')); const th = $('#thread'); if (th.scrollHeight - th.scrollTop - th.clientHeight < 160) th.scrollTop = 1e9; };
  S.gen = true; sendBtn();
  const opts = { max: +ia.longueur || 400, temperature: +ia.temperature || 0 }, onTok = (t) => { raw += t; if (!frame) frame = requestAnimationFrame(paint); };
  let out = { error: 'aucun' }, where = '';
  // 1. en ligne (gros modèle, gratuit dans la limite du quota) ; 2. sinon le modèle de l'appareil ; 3. sinon le cerveau rapide
  if (LLM.cloudUsable(ia)) { out = await LLM.cloud(`${SUPABASE_URL}/functions/v1/blop-chat`, SUPABASE_KEY, messages, { ...opts, key: API.adminKey() }, onTok); where = 'en ligne'; if (out.limit && !S.limitSaid) { S.limitSaid = true; toast('Limite de messages en ligne atteinte pour cette heure'); } }
  if (out.error && !raw && ia.on !== false && LLM.ready()) { out = await LLM.generate(messages, opts, onTok); where = 'appareil'; }
  S.gen = false; if (frame) cancelAnimationFrame(frame);
  if (out.error && !raw) { if (el) el.remove(); else tp.remove(); col.append(tp); return null; }
  const final = LLM.clean(out.text || raw, S.conf.perso.nom);
  if (!final) { if (el) el.remove(); else tp.remove(); col.append(tp); return null; }
  if (el) el.remove(); else tp.remove();
  const mo = settle(S.brain, c.ctx, text, final);
  return { who: 'it', text: final, emo: mo.emotion, src: 'ia', where, q: text, wiki: extra.length ? extra[0].title : '', know: know.map((k) => k.title).slice(0, 3) };
}

/* ---------- saisie ---------- */
function grow() { const t = $('#input'); t.style.height = 'auto'; t.style.height = Math.min(200, t.scrollHeight) + 'px'; }
$('#input').addEventListener('input', () => { grow(); sendBtn(); });
$('#input').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!S.gen) send($('#input').value); } });
$('#form').addEventListener('submit', (e) => { e.preventDefault(); if (S.gen) { LLM.stop(); LLM.stopCloud(); } else send($('#input').value); });
$('#new').addEventListener('click', newChat); $('#new-side').addEventListener('click', newChat); $('#brand').addEventListener('click', newChat);
$('#menu').addEventListener('click', openSide); $('#scrim').addEventListener('click', closeSide);

/* ---------- IA complète ---------- */
function brainCard() {
  if (S.conf.ia.on === false || LLM.L.state === 'ready' || (LLM.cloudUsable(S.conf.ia) && LLM.L.state !== 'loading' && !LLM.L.crash)) return null;
  const d = make('div', 'brain-card'); d.id = 'brain-card';
  const paint = async () => {
    const L = LLM.L;
    if (L.state === 'loading') {
      if (L.phase === 'init') { d.innerHTML = `<b>Blop démarre son cerveau complet…</b><div class="bar"><i class="run"></i></div><span>Quelques secondes. Garde l'app ouverte.</span>`; return; }
      d.innerHTML = `<b>Blop télécharge son cerveau complet…</b><div class="bar"><i style="width:${L.total ? (L.loaded / L.total) * 100 : 3}%"></i></div><span>${L.total ? `${(L.loaded / 1e9).toFixed(2).replace('.', ',')} / ${(L.total / 1e9).toFixed(2).replace('.', ',')} Go` : 'Préparation…'} · une seule fois, ensuite il reste sur l'appareil</span>`; return;
    }
    const m = await LLM.pick(S.conf.ia), go = (t) => { const b = make('button', 'btn pri', t); b.addEventListener('click', () => { LLM.forget(); LLM.start(S.conf.ia); }); d.append(b); };
    if (!m) { d.innerHTML = `<b>Cerveau complet indisponible ici</b><span>${L.crash ? 'Même le plus petit modèle était trop lourd pour la mémoire de cet appareil.' : 'Il faut un navigateur récent avec WebGPU (Safari sur iOS 26, Chrome…).'} Blop répond avec son cerveau rapide.</span>`; return; }
    if (L.crash) { d.innerHTML = `<b>L'app s'est fermée pendant le chargement</b><span>Le modèle était trop lourd pour la mémoire de cet appareil. Essaie la version plus petite : ${esc(m.nom)}, ${LLM.sizeText(m)}.</span>`; go('Essayer'); return; }
    if (L.state === 'error') { d.innerHTML = `<b>Le cerveau complet n'a pas pu démarrer</b><span>${L.error === 'place' ? 'Pas assez de place libre sur l\'appareil.' : 'Cet appareil ou ce navigateur ne le permet peut-être pas.'} Blop répond en mode rapide.</span>`; go('Réessayer'); return; }
    d.innerHTML = `<b>Rends Blop beaucoup plus intelligent</b><span>Un vrai modèle de langage qui tourne sur ton appareil, en privé. Téléchargement unique : ${LLM.sizeText(m)}${m.dev === 'wasm' ? ' (plus lent sans WebGPU)' : ''}. Wi-Fi conseillé.</span>`; go('Activer');
  };
  paint(); d.paint = paint; return d;
}
async function brainSheet() {
  const L = LLM.L, m = (await LLM.pick(S.conf.ia)) || { nom: 'aucun', size: 0 }, i = S.brain.info;
  const bg = make('div', 'sheet-bg'), sh = make('div', 'sheet'); bg.append(sh); document.body.append(bg);
  const close = () => bg.remove(); bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
  const fast = `Cerveau rapide : ${S.lessons.length} leçon${S.lessons.length > 1 ? 's' : ''}${S.brain.wiki.length ? `, ${S.brain.wiki.length} sujet${S.brain.wiki.length > 1 ? "s" : ""} étudié${S.brain.wiki.length > 1 ? "s" : ""} seul` : ''}${i.version ? `, réseau v${i.version}` : ''}. Toujours actif pour les règles, les calculs exacts et les leçons sûres.`;
  const full = S.conf.ia.on === false ? 'Modèle sur l\'appareil : désactivé par l\'administrateur.' : L.state === 'ready' ? `IA complète : ${esc(L.nom)}, sur ${L.device === 'webgpu' ? 'la carte graphique (WebGPU)' : 'le processeur'}. Elle répond à tout le reste, avec la personnalité, les émotions, les leçons et Wikipédia.` : L.state === 'loading' ? `IA complète : téléchargement ${pct()}.` : m.nom === 'aucun' ? 'IA complète : indisponible sur cet appareil (WebGPU absent ou mémoire trop juste).' : `IA complète : ${esc(m.nom)}, ${LLM.sizeText(m)} à télécharger une fois.`;
  const web = S.conf.ia.serveur === false ? '' : LLM.C.state === 'ok' ? `IA en ligne : ${esc(LLM.C.model.split('/').pop() || 'grand modèle')} (Groq, gratuit). Elle répond en premier ; les messages passent par ce service.` : LLM.C.state === 'hs' ? 'IA en ligne : indisponible pour le moment (quota du jour épuisé ou pas configurée), Blop utilise le modèle de l\'appareil ou son cerveau rapide.' : 'IA en ligne : grand modèle gratuit (Groq), utilisé en premier.';
  sh.append(make('h2', '', `Cerveau de ${esc(S.conf.perso.nom)}`), ...(web ? [make('p', '', web)] : []), make('p', '', full), make('p', '', esc(fast)));
  const r = make('div', 'row-btns'), no = make('button', 'btn', 'Fermer'); r.append(no); no.addEventListener('click', close);
  if (S.conf.ia.on !== false && L.state !== 'loading') {
    const go = make('button', 'btn' + (L.state === 'ready' ? '' : ' pri'), L.state === 'ready' ? 'Retirer de l\'appareil' : 'Activer');
    go.addEventListener('click', async () => { close(); if (L.state === 'ready') { LLM.forget(); try { await caches.delete('transformers-cache'); } catch (e) { /* rien */ } toast('Cerveau complet retiré'); } else LLM.start(S.conf.ia); });
    if (m.nom !== 'aucun' || L.state === 'ready') r.prepend(go);
  }
  sh.append(r);
}
LLM.onChange(() => { paintState(); const card = $('#brain-card'); if (card) { if (LLM.L.state === 'ready') { card.remove(); toast('Cerveau complet prêt !'); } else card.paint(); } });
$('#title').addEventListener('click', brainSheet);

/* ---------- connexion admin ---------- */
async function loginSheet() {
  closeSide(); let claimed = true; try { claimed = !!(await API.rpc('blop_status')).claimed; } catch (e) { /* hors ligne */ }
  const bg = make('div', 'sheet-bg'), sh = make('div', 'sheet'), k = make('input', 'field'), k2 = make('input', 'field');
  k.type = k2.type = 'password'; k.placeholder = claimed ? 'Clé admin' : 'Choisis une clé (12 caractères min.)'; k2.placeholder = 'Confirme la clé'; k2.style.marginTop = '10px';
  sh.append(make('h2', '', claimed ? 'Administration' : 'Créer la clé admin'), make('p', '', claimed ? 'Entre ta clé pour personnaliser Blop.' : 'Première connexion : la clé que tu choisis devient la seule clé admin. Garde-la bien, elle ne peut pas être récupérée.'), k);
  if (!claimed) sh.append(k2);
  const r = make('div', 'row-btns'), no = make('button', 'btn', 'Annuler'), ok = make('button', 'btn pri', claimed ? 'Se connecter' : 'Créer'); r.append(no, ok); sh.append(r); bg.append(sh); document.body.append(bg); k.focus();
  const close = () => bg.remove(); no.addEventListener('click', close); bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
  const go = async () => {
    if (!claimed && k.value !== k2.value) return toast('Les deux clés sont différentes');
    ok.disabled = true; try { await API.login(k.value); applyConf(); rebuild(); close(); toast('Connecté'); paintChats(); paintThread(); refreshMisses(); } catch (e) { ok.disabled = false; toast(e.message); }
  };
  ok.addEventListener('click', go); for (const x of [k, k2]) x.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
}
async function refreshMisses() { if (!API.isAdmin()) return; try { const l = await API.admin('blop_misses_list'); S.misses = l.length; } catch (e) { if (/refusée/.test(e.message)) { API.logout(); applyConf(); rebuild(); toast('Clé admin refusée : reconnecte-toi'); } } paintChats(); }

/* ---------- studio ---------- */
let studio = null;
async function openStudio() {
  closeSide();
  const mod = await import('./studio.js');
  studio = mod.open({
    get conf() { return S.conf; }, get lessons() { return S.lessons; }, set lessons(v) { S.lessons = v; }, get model() { return S.model; }, get savoir() { return S.savoir; }, get brain() { return S.brain; },
    rebuild: () => { rebuild(); paintThread(); }, toast, setMisses: (n) => { S.misses = n; paintChats(); },
    logout: () => { API.logout(); applyConf(); rebuild(); paintChats(); paintThread(); toast('Déconnecté'); },
  });
}
// Le Studio en version « Mon Blop » : apparence, émotions, caractère et consignes, gardés sur cet appareil.
async function openMine() {
  closeSide();
  const mod = await import('./studio.js'), work = JSON.parse(JSON.stringify(S.conf));
  studio = mod.open({
    local: true, get conf() { return work; }, get lessons() { return S.lessons; }, get model() { return S.model; }, get savoir() { return S.savoir; }, get brain() { return S.brain; },
    saveLocal: () => { const d = diffMine(S.base, work); try { if (Object.keys(d).length) localStorage.setItem(MINE, JSON.stringify(d)); else localStorage.removeItem(MINE); } catch (e) { toast('Stockage plein'); } applyConf(); },
    reset: () => { localStorage.removeItem(MINE); applyConf(); const fresh = JSON.parse(JSON.stringify(S.conf)); for (const k of Object.keys(work)) delete work[k]; Object.assign(work, fresh); },
    rebuild: () => { rebuild(); paintThread(); paintChats(); }, toast, setMisses: () => {}, logout: () => {},
  });
}

/* ---------- démarrage ---------- */
async function boot() {
  try { const d = JSON.parse(localStorage.getItem('blop.data.v1')); if (d) { setBase(d.conf); S.lessons = d.lessons || []; } else applyConf(); } catch (e) { /* rien en cache */ }
  S.chats = loadChats(); rebuild(); newChat();
  const [d, m, w] = await Promise.all([API.loadBrainData(), API.loadModel(), API.loadSavoir()]);
  if (d) { setBase(d.conf); S.lessons = d.lessons || []; } S.model = m; S.savoir = w; rebuild();
  const crash = LLM.crashCheck(); if (crash) paintThread();
  if (!crash && S.conf.ia.on !== false && (LLM.wanted() || (S.conf.ia.auto && (await LLM.hasGpu()) && !/Mobile|Android|iPhone|iPad/i.test(navigator.userAgent)))) LLM.start(S.conf.ia);
  if (!current().msgs.length) paintThread(); refreshMisses();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
window.__blop = { S, send, newChat, openStudio, openMine, LLM };
boot();
