// Blop — application de discussion (style épuré). Tout le « cerveau » tourne dans le navigateur (js/core.js) :
// leçons et réglages lus sur Supabase, réseau de neurones entraîné sur GitHub (model/model.json).
import { createBrain, reply, welcome, fillConf, emotionOf, rngOf } from './core.js';
import { drawBlop, BlopView } from './face.js';
import * as API from './api.js';

const $ = (s) => document.querySelector(s);
const make = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ICON = {
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/></svg>',
  ok: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  fix: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>',
  studio: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/></svg>',
  key: '<svg viewBox="0 0 24 24"><circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l2 2M14 9l2 2"/></svg>',
};
const SUGG = [['Qui es-tu ?', 'et que sais-tu faire'], ['Résous 2x + 3 = 7', 'avec les étapes'], ['Raconte une blague', 'pour sourire'], ['Combien font 15 % de 80 ?', 'calcul rapide']];

/* ---------- état ---------- */
const S = { conf: fillConf({}), lessons: [], model: null, brain: null, chats: [], cur: null, busy: false, misses: 0 };
const CHATS = 'blop.chats.v1';
const loadChats = () => { try { const c = JSON.parse(localStorage.getItem(CHATS)); return Array.isArray(c) ? c : []; } catch (e) { return []; } };
const saveChats = () => { try { localStorage.setItem(CHATS, JSON.stringify(S.chats.filter((c) => c.msgs.length).slice(0, 60))); } catch (e) { /* plein */ } };
const current = () => S.chats.find((c) => c.id === S.cur);
function rebuild() { S.brain = createBrain({ conf: S.conf, lessons: S.lessons, model: S.model }); paintState(); paintBrand(); }

/* ---------- petits outils ---------- */
let toastT = 0;
export function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2200); }
function paintAvatar(cv, emoId, px) { const d = Math.min(3, devicePixelRatio || 1); cv.width = cv.height = Math.round(px * d); const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); drawBlop(x, px, S.conf.look, emotionOf(S.brain, emoId), 1.2, {}); }
function paintBrand() { paintAvatar($('#brand-av'), 'neutre', 28); $('#brand span').textContent = S.conf.perso.nom; $('#title b').textContent = S.conf.perso.nom; $('#input').placeholder = `Message à ${S.conf.perso.nom}`; document.title = S.conf.perso.nom; }
function paintState() {
  const i = S.brain.info, el = $('#state');
  el.textContent = i.state === 'aucun' || i.state === 'illisible' ? '' : `v${i.version}`;
  el.title = i.state === 'a-jour' ? `Cerveau v${i.version}, entraîné ${new Date(i.at).toLocaleString('fr-FR')}` : 'Des leçons récentes sont comprises en mode rapide en attendant le prochain entraînement';
}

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
  } else { const lg = make('button', 'side-btn', `${ICON.key}<span>Administration</span>`); lg.addEventListener('click', loginSheet); acc.append(lg); }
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
    e.append(g); th.append(e); heroView = new BlopView(cv); heroView.set(S.conf.look, emotionOf(S.brain, w.emotion || 'joie')); return;
  }
  const col = make('div', 'col'); th.append(col);
  c.msgs.forEach((m, i) => col.append(msgEl(m, i === c.msgs.length - 1)));
  th.scrollTop = th.scrollHeight;
}
function msgEl(m, last) {
  if (m.who === 'me') { const d = make('div', 'msg me'); d.append(make('div', 'txt', esc(m.text))); return d; }
  const d = make('div', 'msg it'), cv = make('canvas', 'av'), body = make('div', 'body'); paintAvatar(cv, m.emo, 30);
  const txt = make('div', 'txt', esc(m.text)); body.append(txt);
  if (m.steps && m.steps.length) body.append(make('ol', 'steps', m.steps.map((s) => `<li>${esc(s)}</li>`).join('')));
  if (last && m.buttons && m.buttons.length) { const q = make('div', 'qr'); for (const b of m.buttons) { const x = make('button', '', esc(b)); x.addEventListener('click', () => send(b)); q.append(x); } body.append(q); }
  body.append(acts(m, body)); d.append(cv, body); return d;
}
const SRC = { leçon: 'leçon', savoir: 'savoir', base: 'bavardage', maths: 'maths', automatisation: 'automatisation', mémoire: 'mémoire', rêverie: 'rêverie', inconnu: 'ne sait pas', accueil: 'accueil' };
function acts(m, body) {
  const a = make('div', 'acts'), cp = make('button', '', ICON.copy); cp.title = 'Copier';
  cp.addEventListener('click', async () => { try { await navigator.clipboard.writeText(m.text); cp.innerHTML = ICON.ok; setTimeout(() => (cp.innerHTML = ICON.copy), 1500); } catch (e) { toast('Copie impossible'); } });
  a.append(cp);
  if (API.isAdmin() && m.q) {
    const fx = make('button', '', `${ICON.fix}<span>${m.src === 'inconnu' ? 'Lui apprendre' : 'Corriger'}</span>`); fx.style.display = 'flex';
    fx.addEventListener('click', () => teachInline(body, m)); a.append(fx);
    a.append(make('span', 'meta', esc(`${SRC[m.src] || m.src}${m.lessonId ? ' #' + m.lessonId : ''}${m.how === 'réseau' ? ` · réseau ${Math.round((m.p || 0) * 100)} %` : m.how === 'recherche' ? ` · ${Math.round((m.conf || 0) * 100)} %` : ''}`)));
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
async function send(text) {
  text = String(text || '').trim(); if (!text || S.busy) return;
  let c = current(); if (!c) { newChat(); c = current(); }
  const inp = $('#input'); inp.value = ''; grow(); $('#send').disabled = true;
  if (!c.msgs.length) { c.title = text.slice(0, 48); }
  c.msgs.push({ who: 'me', text }); c.at = Date.now(); paintThread(); paintChats();
  S.busy = true; const col = $('#thread .col'), tp = make('div', 'msg it'), cv = make('canvas', 'av'); paintAvatar(cv, c.ctx.mood && c.ctx.mood.id, 30);
  const bd = make('div', 'body'); bd.append(make('div', 'typing', '<i></i><i></i><i></i>')); tp.append(cv, bd); tp.classList.add('anim'); col.append(tp); const mine = col.lastElementChild.previousElementSibling; if (mine) mine.classList.add('anim'); $('#thread').scrollTop = 1e9;
  c.ctx.rng = Math.random; const r = reply(S.brain, text, c.ctx); delete c.ctx.rng;
  await new Promise((ok) => setTimeout(ok, 380 + Math.min(700, r.text.length * 6)));
  if (r.unknown && !API.isAdmin()) API.miss(text);
  const m = { who: 'it', text: r.text, emo: r.emotion, src: r.source, steps: r.steps, buttons: r.buttons, q: text, lessonId: r.lessonId, how: r.how, p: r.p, conf: r.conf };
  // la réponse s'écrit mot à mot
  tp.remove(); const el = msgEl({ ...m, text: '', steps: [], buttons: [] }, false); el.classList.add('anim'); col.append(el); const tx = el.querySelector('.txt'), words = r.text.split(/(\s+)/);
  let i = 0; await new Promise((done) => { const tick = () => { i += 2; tx.textContent = words.slice(0, i).join(''); tx.append(make('span', 'caret')); $('#thread').scrollTop = 1e9; if (i < words.length) setTimeout(tick, 22); else done(); }; tick(); });
  c.msgs.push(m); saveChats(); S.busy = false; paintThread(); $('#send').disabled = !$('#input').value.trim();
}

/* ---------- saisie ---------- */
function grow() { const t = $('#input'); t.style.height = 'auto'; t.style.height = Math.min(200, t.scrollHeight) + 'px'; }
$('#input').addEventListener('input', () => { grow(); $('#send').disabled = !$('#input').value.trim() || S.busy; });
$('#input').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send($('#input').value); } });
$('#form').addEventListener('submit', (e) => { e.preventDefault(); send($('#input').value); });
$('#new').addEventListener('click', newChat); $('#new-side').addEventListener('click', newChat); $('#brand').addEventListener('click', newChat);
$('#menu').addEventListener('click', openSide); $('#scrim').addEventListener('click', closeSide);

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
    ok.disabled = true; try { await API.login(k.value); close(); toast('Connecté'); paintChats(); paintThread(); refreshMisses(); } catch (e) { ok.disabled = false; toast(e.message); }
  };
  ok.addEventListener('click', go); for (const x of [k, k2]) x.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
}
async function refreshMisses() { if (!API.isAdmin()) return; try { const l = await API.admin('blop_misses_list'); S.misses = l.length; } catch (e) { if (/refusée/.test(e.message)) { API.logout(); toast('Clé admin refusée : reconnecte-toi'); } } paintChats(); }

/* ---------- studio ---------- */
let studio = null;
async function openStudio() {
  closeSide();
  const mod = await import('./studio.js');
  studio = mod.open({
    get conf() { return S.conf; }, get lessons() { return S.lessons; }, set lessons(v) { S.lessons = v; }, get model() { return S.model; }, get brain() { return S.brain; },
    rebuild: () => { rebuild(); paintThread(); }, toast, setMisses: (n) => { S.misses = n; paintChats(); },
    logout: () => { API.logout(); paintChats(); paintThread(); toast('Déconnecté'); },
  });
}

/* ---------- démarrage ---------- */
async function boot() {
  try { const d = JSON.parse(localStorage.getItem('blop.data.v1')); if (d) { S.conf = fillConf(d.conf); S.lessons = d.lessons || []; } } catch (e) { /* rien en cache */ }
  S.chats = loadChats(); rebuild(); newChat();
  const [d, m] = await Promise.all([API.loadBrainData(), API.loadModel()]);
  if (d) { S.conf = fillConf(d.conf); S.lessons = d.lessons || []; } S.model = m; rebuild();
  if (!current().msgs.length) paintThread(); refreshMisses();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
window.__blop = { S, send, newChat, openStudio };
boot();
