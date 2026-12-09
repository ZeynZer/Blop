// Blop — Studio de l'admin (chargé seulement à l'ouverture). Présentation façon Réglages iOS :
// À apprendre (questions inconnues des visiteurs), Leçons, Apparence, Émotions, Automatisations, Maths, Personnalité, Entraînement.
import { emotionOf, splitLines, answers, classOf, trainHash, reply, BASE } from './core.js';
import { solve } from './math.js';
import { BlopView, drawBlop, FORMES, YEUX, ACCESSOIRES, FACE_YEUX, FACE_BOUCHE } from './face.js';
import * as API from './api.js';
import { REPO } from './config.js';

const make = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ago = (iso) => { if (!iso) return 'jamais'; const m = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000)); return m < 1 ? 'à l\'instant' : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : `il y a ${Math.round(m / 1440)} j`; };
const I = (p) => `<svg viewBox="0 0 24 24">${p}</svg>`;
const SECTIONS = [
  ['inbox', 'À apprendre', '#ff9500', I('<path d="M4 13h4l1.5 3h5L16 13h4"/><path d="M5 13l2-7h10l2 7v5H5z"/>')],
  ['ia', 'IA complète', '#007aff', I('<path d="M12 3l1.8 4.6L18.5 9l-4.7 1.6L12 15l-1.8-4.4L5.5 9l4.7-1.4z"/><path d="M18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>')],
  ['lessons', 'Leçons', '#0a84ff', I('<path d="M5 4.5h9a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h9"/>')],
  ['look', 'Apparence', '#ff2d55', I('<circle cx="12" cy="12" r="8"/><circle cx="9" cy="10" r="1.2"/><circle cx="15" cy="10" r="1.2"/><path d="M9 15c1.6 1.3 4.4 1.3 6 0"/>')],
  ['emo', 'Émotions', '#ff3b30', I('<path d="M12 20s-7-4.3-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.7-7 10-7 10z"/>')],
  ['auto', 'Automatisations', '#af52de', I('<path d="M13 3L5 13h6l-1 8 8-10h-6z"/>')],
  ['math', 'Maths', '#34c759', I('<path d="M5 7h6M8 4v6M14 6.5h5M14 15l5 5M19 15l-5 5M5 17.5h6"/>')],
  ['perso', 'Personnalité', '#8e8e93', I('<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c1.2-3.6 4-5 7-5s5.8 1.4 7 5"/>')],
  ['train', 'Entraînement', '#5856d6', I('<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a3 3 0 0 0-3-1zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1"/>')],
];
// Pour les visiteurs (« Mon Blop ») : seulement ce qui change leur Blop à eux.
const MINE = [['look', 'Apparence', '#ff2d55'], ['emo', 'Émotions', '#ff3b30'], ['perso', 'Personnalité', '#8e8e93'], ['style', 'Façon de répondre', '#007aff']];
const BACK = I('<path d="M15 5l-7 7 7 7"/>');

export function open(B) {
  const conf = B.conf, LOCAL = !!B.local, LIST = LOCAL ? MINE.map(([k, n, c]) => [k, n, c, SECTIONS.find((x) => x[0] === k)?.[3] || SECTIONS[1][3]]) : SECTIONS;
  let view = innerWidth > 820 ? (LOCAL ? 'look' : 'inbox') : null, saveT = 0, misses = [];
  const root = make('div', 'studio'), nav = make('div', 'st-nav'), pane = make('div', 'st-pane'); root.append(nav, pane); document.body.append(root);
  const close = () => { root.remove(); document.removeEventListener('keydown', onKey); B.rebuild(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); }; document.addEventListener('keydown', onKey);

  /* ---------- composants façon iOS ---------- */
  const group = (...rows) => { const g = make('div', 'group'); g.append(...rows.filter(Boolean)); return g; };
  const cap = (t) => make('div', 'cap', esc(t)), foot = (t) => make('div', 'foot', t);
  const row = (label, ctl, cls) => { const r = make('div', 'row ' + (cls || '')); r.append(make('span', 'lbl', esc(label))); if (ctl) r.append(ctl); return r; };
  const sw = (label, get, set) => { const c = make('input', 'switch'); c.type = 'checkbox'; c.checked = !!get(); c.addEventListener('change', () => set(c.checked)); return row(label, c); };
  const sel = (label, pairs, get, set) => { const s = make('select'); s.innerHTML = pairs.map(([k, n]) => `<option value="${esc(k)}"${String(k) === String(get()) ? ' selected' : ''}>${esc(n)}</option>`).join(''); s.addEventListener('change', () => set(s.value)); return row(label, s); };
  const rng = (label, a, b, s, get, set, live) => { const r = make('input'); r.type = 'range'; r.min = a; r.max = b; r.step = s; r.value = get(); r.addEventListener('input', () => { if (live) live(+r.value); }); r.addEventListener('change', () => set(+r.value)); return row(label, r); };
  const col = (label, get, set, live) => { const c = make('input'); c.type = 'color'; c.value = get(); c.addEventListener('input', () => live && live(c.value)); c.addEventListener('change', () => set(c.value)); return row(label, c); };
  const txt = (label, get, set, ph, max) => { const i = make('input'); i.value = get() || ''; i.placeholder = ph || ''; if (max) i.maxLength = max; i.addEventListener('change', () => set(i.value.trim())); return row(label, i); };
  const area = (get, set, ph, note, rows) => { const r = make('div', 'row col-row'), t = make('textarea'); t.value = get() || ''; t.placeholder = ph || ''; if (rows) t.rows = rows; t.addEventListener('change', () => set(t.value)); r.append(t); if (note) r.append(make('small', '', note)); return r; };
  const act = (label, f, red) => { const r = make('div', 'row act' + (red ? ' red' : ''), esc(label)); r.addEventListener('click', f); return r; };
  const seg = (pairs, get, set) => { const s = make('div', 'seg'); const paint = () => s.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.k === String(get()))); for (const [k, n] of pairs) { const b = make('button', '', esc(n)); b.dataset.k = k; b.addEventListener('click', () => { set(k); paint(); }); s.append(b); } paint(); return s; };
  const emoPairs = (none) => [['', none], ...conf.emotions.map((e) => [e.id, `${e.emoji ? e.emoji + ' ' : ''}${e.nom}`])];
  let armed = null; const twice = (k) => { if (armed === k) { armed = null; return true; } armed = k; B.toast('Touche encore pour confirmer'); setTimeout(() => { if (armed === k) armed = null; }, 3000); return false; };
  let savedEl = null;
  function save() { if (LOCAL) { B.saveLocal(); if (savedEl) savedEl.textContent = 'Enregistré sur cet appareil'; B.rebuild(); return; } if (savedEl) savedEl.textContent = '…'; clearTimeout(saveT); saveT = setTimeout(async () => { try { await API.admin('blop_set_conf', { p_conf: conf }); if (savedEl) savedEl.textContent = 'Enregistré'; } catch (e) { if (savedEl) savedEl.textContent = ''; B.toast(e.message); } }, 700); B.rebuild(); }
  const teach = async (args) => { const id = await API.admin('blop_teach', { p_id: null, p_tags: '', p_emotion: '', ...args }); return +id; };

  /* ---------- navigation ---------- */
  function paintNav() {
    nav.textContent = ''; const h = make('h1', '', LOCAL ? 'Mon ' + esc(conf.perso.nom) : 'Studio'), x = make('button', 'btn', 'Fermer'); x.addEventListener('click', close); h.append(x); nav.append(h);
    const g = group();
    if (LOCAL) nav.append(foot('Ton Blop à toi : ces réglages restent sur cet appareil et ne changent rien pour les autres.'));
    for (const [k, n, c, ic] of LIST) {
      const r = make('div', 'row ic link' + (k === view && innerWidth > 820 ? ' on' : ''));
      const badge = k === 'inbox' && misses.length ? `<span class="badge" style="margin-left:0">${misses.length}</span>` : k === 'lessons' ? `<span class="val">${B.lessons.length}</span>` : '';
      r.innerHTML = `<span class="tile" style="background:${c}">${ic}</span><span class="lbl">${esc(n)}</span>${badge}`; r.addEventListener('click', () => show(k)); g.append(r);
    }
    nav.append(g, make('div', '', '&nbsp;'), LOCAL
      ? group(act('Revenir au Blop d\'origine', () => { if (!twice('reset')) return; B.reset(); B.rebuild(); B.toast('Blop d\'origine rétabli'); paintNav(); if (view) show(view); }, true))
      : group(act('Se déconnecter', () => { if (!twice('out')) return; close(); B.logout(); }, true)));
  }
  function show(k) {
    view = k; paintNav(); root.classList.add('detail'); pane.textContent = ''; pane.scrollTop = 0;
    const inner = make('div', 'st-inner'), head = make('div', 'st-head'), back = make('button', 'st-back', BACK + (LOCAL ? 'Mon Blop' : 'Studio')); back.addEventListener('click', () => root.classList.remove('detail'));
    savedEl = make('span', 'saved'); head.append(back); const s = LIST.find((x) => x[0] === k); const h2 = make('h2', '', esc(s[1])); head.append(h2, savedEl); inner.append(head); pane.append(inner);
    ({ inbox, ia, lessons, look, emo, auto, math, perso, train, style })[k](inner);
  }

  /* ---------- à apprendre ---------- */
  async function loadMisses() { try { misses = await API.admin('blop_misses_list'); B.setMisses(misses.length); } catch (e) { B.toast(e.message); } }
  function inbox(el) {
    el.append(foot('Les questions des visiteurs auxquelles Blop n\'a pas su répondre (anonymes, regroupées). Donne la réponse : il la sait aussitôt.'));
    const g = group(); el.append(g);
    const paint = () => {
      g.textContent = ''; if (!misses.length) { g.append(row('Rien à apprendre pour l\'instant 🎉')); return; }
      for (const m of misses) {
        const r = make('div', 'lesson'); r.innerHTML = `<b>${esc(m.q)}</b><p>${m.n > 1 ? `posée ${m.n} fois · ` : ''}${ago(m.at)}</p>`;
        r.addEventListener('click', () => {
          if (r.querySelector('.teach')) return; const f = make('div', 'teach'), t = make('textarea'); t.placeholder = 'Sa réponse…';
          const rb = make('div', 'row-btns'), ig = make('button', 'btn', 'Ignorer'), ok = make('button', 'btn pri', 'Retenir'); rb.append(ig, ok); f.append(t, rb); r.append(f); t.focus();
          f.addEventListener('click', (e) => e.stopPropagation());
          ig.addEventListener('click', async () => { await API.admin('blop_miss_done', { p_k: m.k }).catch(() => {}); misses = misses.filter((x) => x !== m); B.setMisses(misses.length); paint(); paintNav(); });
          ok.addEventListener('click', async () => { if (!t.value.trim()) return B.toast('Écris la réponse'); ok.disabled = true;
            try { const id = await teach({ p_kind: 'qa', p_q: m.q, p_a: t.value.trim(), p_tags: 'visiteur' }); B.lessons.push({ id, kind: 'qa', q: m.q, a: t.value.trim(), tags: 'visiteur', emotion: '' }); await API.admin('blop_miss_done', { p_k: m.k }).catch(() => {}); misses = misses.filter((x) => x !== m); B.setMisses(misses.length); B.rebuild(); paint(); paintNav(); B.toast('Appris'); }
            catch (e) { ok.disabled = false; B.toast(e.message); } });
        });
        g.append(r);
      }
    };
    paint(); loadMisses().then(() => { paint(); paintNav(); });
  }

  /* ---------- leçons ---------- */
  function lessons(el) {
    const s = make('div', 'search', I('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>')), q = make('input'); q.placeholder = 'Rechercher'; s.append(q);
    const list = group(), K = { qa: 'Q/R', fait: 'Fait', texte: 'Texte', correction: 'Correction' };
    const add = act('Nouvelle leçon', () => editor(null));
    el.append(s, group(add), make('div', '', '&nbsp;'), cap(`${B.lessons.length} leçons`), list);
    const paint = () => {
      list.textContent = ''; const f = q.value.trim().toLowerCase();
      const rows = B.lessons.filter((l) => !f || (l.q + ' ' + l.a + ' ' + (l.tags || '')).toLowerCase().includes(f)).slice().reverse().slice(0, 300);
      for (const l of rows) {
        const e = l.emotion ? emotionOf(B.brain, l.emotion) : null, r = make('div', 'lesson');
        r.innerHTML = `<b><span class="pill">${K[l.kind] || l.kind}</span>${esc(l.q ? splitLines(l.q)[0] : l.a.slice(0, 60))}${e ? ' ' + esc(e.emoji || '') : ''}</b><p>${esc(l.kind === 'qa' || l.kind === 'correction' ? answers(l.a).join('  ·  ') : l.a)}</p>`;
        r.addEventListener('click', () => editor(l)); list.append(r);
      }
      if (!rows.length) list.append(row(B.lessons.length ? 'Aucun résultat' : 'Aucune leçon pour l\'instant'));
    };
    q.addEventListener('input', paint); paint();
    const bulk = area(() => '', () => {}, 'question => réponse\nc\'est quoi critical => Un jeu de fusion d\'astres !', 'Une leçon par ligne.', 4), bt = bulk.querySelector('textarea');
    el.append(make('div', '', '&nbsp;'), cap('Import rapide'), group(bulk, act('Tout apprendre', async () => {
      const rows = bt.value.split('\n').map((x) => x.split('=>')).filter((x) => x.length >= 2 && x[0].trim() && x.slice(1).join('=>').trim()); if (!rows.length) return B.toast('Format : question => réponse');
      let n = 0; for (const [qq, ...aa] of rows) { try { const a = aa.join('=>').trim(), id = await teach({ p_kind: 'qa', p_q: qq.trim(), p_a: a, p_tags: 'import' }); B.lessons.push({ id, kind: 'qa', q: qq.trim(), a, tags: 'import', emotion: '' }); n++; } catch (e) { B.toast(e.message); break; } }
      bt.value = ''; B.rebuild(); paint(); paintNav(); B.toast(`${n} leçon${n > 1 ? 's' : ''} apprise${n > 1 ? 's' : ''}`);
    })));
    function editor(l) {
      el.textContent = ''; const head = make('div', 'st-head'), bk = make('button', 'st-back', BACK + 'Leçons'); bk.style.display = 'inline-flex'; bk.addEventListener('click', () => show('lessons'));
      head.append(bk, make('h2', '', l ? `Leçon #${l.id}` : 'Nouvelle leçon')); el.append(head);
      const v = l ? { ...l, kind: l.kind === 'correction' ? 'qa' : l.kind } : { kind: 'qa', q: '', a: '', tags: '', emotion: '' };
      const body = make('div'); el.append(group(row('Type', seg([['qa', 'Question'], ['fait', 'Fait'], ['texte', 'Texte']], () => v.kind, (k) => { v.kind = k; paint(); }))), make('div', '', '&nbsp;'), body);
      const paint = () => {
        body.textContent = ''; const k = v.kind;
        body.append(cap(k === 'qa' ? 'Questions (une façon de demander par ligne)' : k === 'fait' ? 'Sujet (facultatif)' : 'Titre (facultatif)'), group(area(() => v.q, (x) => (v.q = x), k === 'qa' ? 'c\'est quoi critical\nparle-moi de critical' : '', '', k === 'qa' ? 3 : 1)),
          cap(k === 'qa' ? 'Réponse' : k === 'fait' ? 'Le fait' : 'Le texte'), group(area(() => v.a, (x) => (v.a = x), k === 'texte' ? 'Colle un article, des notes… Blop le découpe en phrases.' : '', k === 'qa' ? 'Plusieurs réponses au choix : sépare-les par une ligne ---' : '', k === 'texte' ? 10 : 4)),
          foot(k === 'qa' ? 'Variables : {nom}, {blop}, {heure}, {date}, {jour}, {humeur}, {hasard:a|b|c}, {calc:6*7}.' : 'Utilisé quand aucune leçon question/réponse ne correspond.'),
          group(sel('Émotion', emoPairs('Automatique'), () => v.emotion, (x) => (v.emotion = x)), txt('Étiquettes', () => v.tags, (x) => (v.tags = x), 'facultatif', 200)), make('div', '', '&nbsp;'),
          group(act(l ? 'Enregistrer' : 'Apprendre', async () => {
            body.querySelectorAll('textarea,input').forEach((x) => x.dispatchEvent(new Event('change')));
            if (!v.a.trim()) return B.toast('Il manque la réponse'); if (v.kind === 'qa' && !v.q.trim()) return B.toast('Il manque la question');
            try { const id = await API.admin('blop_teach', { p_id: l ? l.id : null, p_kind: v.kind, p_q: v.q, p_a: v.a, p_tags: v.tags || '', p_emotion: v.emotion || '' });
              const n = { id: +id, kind: v.kind, q: v.q.trim(), a: v.a.trim(), tags: v.tags || '', emotion: v.emotion || '' }; const i = B.lessons.findIndex((x) => x.id === n.id); if (i >= 0) B.lessons[i] = n; else B.lessons.push(n);
              B.rebuild(); B.toast(l ? 'Enregistré' : 'Appris'); show('lessons');
            } catch (e) { B.toast(e.message); }
          })));
        if (l) body.append(group(act('Oublier cette leçon', async () => { if (!twice('del')) return; try { await API.admin('blop_forget', { p_id: l.id }); B.lessons = B.lessons.filter((x) => x.id !== l.id); B.rebuild(); B.toast('Oublié'); show('lessons'); } catch (e) { B.toast(e.message); } }, true)));
      };
      paint();
    }
  }

  /* ---------- apparence ---------- */
  function look(el) {
    const L = conf.look, pv = make('div', 'pv'), cv = make('canvas'), chips = make('div', 'chips'); pv.append(cv, chips); let pe = 'neutre';
    const v = new BlopView(cv), upd = () => v.set(L, emotionOf(B.brain, pe));
    const paintChips = () => { chips.textContent = ''; for (const e of conf.emotions) { const b = make('button', e.id === pe ? 'on' : '', `${esc(e.emoji || '')} ${esc(e.nom)}`); b.addEventListener('click', () => { pe = e.id; paintChips(); upd(); }); chips.append(b); } };
    paintChips(); upd();
    const set = (k) => (x) => { L[k] = x; upd(); save(); }, live = (k) => (x) => { L[k] = x; upd(); };
    const sw2 = make('div', 'swatches');
    for (const [a, b] of [['#5b8cff', '#b46bff'], ['#ff8a3d', '#ff3d6e'], ['#3dffb0', '#18a0ff'], ['#ff9ad5', '#ffd36e'], ['#2a2f6b', '#7a3dff'], ['#ffd34d', '#ff8a00'], ['#c9f2ff', '#7ac4ff'], ['#7dff6a', '#1fa35c'], ['#e5e5ea', '#8e8e93']]) { const x = make('button'); x.style.background = `linear-gradient(135deg,${a},${b})`; x.addEventListener('click', () => { L.c1 = a; L.c2 = b; save(); show('look'); }); sw2.append(x); }
    el.append(group(pv), make('div', '', '&nbsp;'), cap('Couleurs'), group(sw2, col('Couleur 1', () => L.c1, set('c1'), live('c1')), col('Couleur 2', () => L.c2, set('c2'), live('c2')), rng('Brillance', 0, 1, 0.05, () => L.brillance, set('brillance'), live('brillance')), rng('Halo', 0, 1, 0.05, () => L.halo, set('halo'), live('halo'))),
      cap('Forme'), group(sel('Forme', FORMES, () => L.forme, set('forme')), rng('Gélatine', 0, 1, 0.05, () => L.gelee, set('gelee'), live('gelee'))),
      cap('Visage'), group(sel('Yeux', YEUX, () => L.yeux, set('yeux')), rng('Taille des yeux', 0.6, 1.6, 0.05, () => L.tailleYeux, set('tailleYeux'), live('tailleYeux')), rng('Écart', 0.7, 1.4, 0.05, () => L.ecartYeux, set('ecartYeux'), live('ecartYeux')), col('Pupilles', () => L.pupilles, set('pupilles'), live('pupilles')), sw('Bouche', () => L.bouche !== false, set('bouche')), sw('Joues roses', () => L.joues !== false, set('joues'))),
      cap('Accessoire'), group(sel('Accessoire', ACCESSOIRES, () => L.accessoire, set('accessoire')), col('Couleur', () => L.couleurAcc, set('couleurAcc'), live('couleurAcc'))));
  }

  /* ---------- émotions ---------- */
  function emo(el) {
    el.append(group(rng('Expressivité', 0, 1, 0.05, () => conf.perso.expressivite, (x) => { conf.perso.expressivite = x; save(); })), foot('À quel point il montre ses émotions dans ses phrases. Chaque émotion change son visage, son halo et ses petites phrases ; une leçon ou une automatisation peut en imposer une, sinon il réagit aux mots de la personne.'));
    for (const e of conf.emotions) {
      const ic = make('canvas', 'emo-ic'); const paintIc = () => { const d = Math.min(3, devicePixelRatio || 1); ic.width = ic.height = 44 * d; const x = ic.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); drawBlop(x, 44, conf.look, e, 1.3, {}); }; paintIc();
      const hd = make('div', 'row'), nm = make('input'); nm.value = e.nom; nm.style.textAlign = 'left'; nm.style.color = 'var(--text)'; nm.style.fontWeight = '600';
      nm.addEventListener('change', () => { e.nom = nm.value.trim() || e.nom; save(); }); hd.append(ic, nm);
      const c = (fn) => (x) => { fn(x); paintIc(); save(); };
      el.append(group(hd, txt('Émoji', () => e.emoji, c((x) => (e.emoji = x.slice(0, 4)))), col('Couleur du halo', () => e.couleur, c((x) => (e.couleur = x))), sel('Yeux', FACE_YEUX, () => e.yeux, c((x) => (e.yeux = x))), sel('Bouche', FACE_BOUCHE, () => e.bouche, c((x) => (e.bouche = x))),
        e.id === 'neutre' ? null : area(() => (e.mots || []).join(', '), c((x) => (e.mots = x.split(',').map((w) => w.trim()).filter(Boolean).slice(0, 60))), 'Mots déclencheurs, séparés par des virgules', 'Mots déclencheurs', 2),
        area(() => (e.phrases || []).join('\n'), c((x) => (e.phrases = x.split('\n').map((w) => w.trim()).filter(Boolean).slice(0, 20))), 'Ce qu\'il dit (une phrase par ligne)', 'Petites phrases', 2),
        e.id === 'neutre' ? null : act('Supprimer', () => { if (!twice('emo' + e.id)) return; conf.emotions = conf.emotions.filter((x) => x !== e); save(); show('emo'); }, true)), make('div', '', '&nbsp;'));
    }
    el.append(group(act('Nouvelle émotion', () => { const n = prompt('Nom de la nouvelle émotion (ex. Fierté)'); if (!n || !n.trim()) return; const id = n.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').slice(0, 24) || 'emo' + Date.now(); if (conf.emotions.some((x) => x.id === id)) return B.toast('Existe déjà'); conf.emotions.push({ id, nom: n.trim().slice(0, 24), emoji: '✨', couleur: '#ffc247', yeux: 'normal', bouche: 'sourire', mots: [], phrases: [] }); save(); show('emo'); })));
  }

  /* ---------- automatisations ---------- */
  function auto(el) {
    const QUAND = [['contient', 'Contient'], ['commence', 'Commence par'], ['exact', 'Est exactement'], ['regex', 'Expression régulière'], ['bienvenue', 'À l\'accueil'], ['inconnu', 'Quand il ne sait pas']];
    el.append(foot('Des règles qui passent avant tout le reste : réponses au choix, émotion, boutons de réponse rapide, plages horaires, priorité. Variables : {nom}, {blop}, {heure}, {date}, {jour}, {humeur}, {question}, {hasard:a|b}, {calc:6*7}.'));
    conf.autos.forEach((a, i) => {
      const u = (k, f) => (x) => { a[k] = f ? f(x) : x; save(); };
      el.append(cap(a.nom || 'Règle'), group(txt('Nom', () => a.nom, u('nom'), 'Nom de la règle', 40), sw('Active', () => a.on !== false, u('on')), sel('Quand', QUAND, () => a.quand || 'contient', (x) => { a.quand = x; save(); show('auto'); }),
        a.quand === 'bienvenue' || a.quand === 'inconnu' ? null : area(() => a.motif, u('motif'), 'Mots ou phrases, un par ligne', 'Déclencheurs', 2),
        area(() => (a.reponses || []).join('\n'), u('reponses', (x) => x.split('\n').map((w) => w.trim()).filter(Boolean).slice(0, 30)), 'Réponses (une par ligne, choisie au hasard)', 'Réponses', 3),
        sel('Émotion', emoPairs('Automatique'), () => a.emotion || '', u('emotion')), txt('Boutons', () => (a.boutons || []).join(', '), u('boutons', (x) => x.split(',').map((w) => w.trim()).filter(Boolean).slice(0, 6)), 'Oui, Non'),
        txt('Heures', () => a.heures, u('heures'), 'ex. 8-12'), txt('Priorité', () => String(a.priorite || 0), u('priorite', (x) => +x || 0), '0'),
        act('Supprimer la règle', () => { if (!twice('a' + i)) return; conf.autos.splice(i, 1); save(); show('auto'); }, true)), make('div', '', '&nbsp;'));
    });
    const t = make('input'), out = make('div', 'row'); t.placeholder = 'Écris un message…'; out.hidden = true;
    t.addEventListener('input', () => { const r = t.value.trim() ? reply(B.brain, t.value, { mood: { id: 'neutre', level: 0 } }) : null; out.hidden = !r; if (r) out.innerHTML = `<span class="lbl">${esc(r.text)}</span><span class="val">${esc(r.source === 'automatisation' ? r.auto || 'règle' : r.source)}</span>`; });
    el.append(group(act('Nouvelle règle', () => { conf.autos.push({ nom: 'Nouvelle règle', on: true, quand: 'contient', motif: '', reponses: [], emotion: '', boutons: [], heures: '', priorite: 0 }); save(); show('auto'); })), make('div', '', '&nbsp;'), cap('Tester'), group(row('Message', t), out));
  }

  /* ---------- maths ---------- */
  function math(el) {
    const M = conf.maths, u = (k) => (x) => { M[k] = x; save(); };
    const t = make('input'), out = make('div', 'row col-row'); t.placeholder = 'résous x² − 5x + 6 = 0'; out.hidden = true;
    t.addEventListener('input', () => { const r = solve(t.value, M); out.hidden = !t.value.trim(); out.innerHTML = r ? `<b>${esc(r.text)}</b>${r.steps && r.steps.length ? `<small>${r.steps.map(esc).join('<br>')}</small>` : ''}` : '<small>Pas un calcul : Blop répondra autrement.</small>'; });
    el.append(group(sw('Calculs', () => M.on !== false, u('on')), sw('Fonctions (sin, log, exp…)', () => M.fonctions !== false, u('fonctions')), sw('Équations', () => M.equations !== false, u('equations')), sw('Conversions d\'unités', () => M.conversions !== false, u('conversions')), sw('Nombres premiers, PGCD…', () => M.premiers !== false, u('premiers')), sw('Montrer les étapes', () => M.etapes !== false, u('etapes')), sel('Précision', [[2, '2 décimales'], [4, '4 décimales'], [6, '6 décimales'], [10, '10 décimales']], () => M.decimales, (x) => { M.decimales = +x; save(); })),
      foot('En français ou en symboles : « combien font 12 fois 7 », « racine carrée de 144 », « 15 % de 80 », équations du 1ᵉʳ et 2ᵉ degré (et autres par recherche numérique), conversions (longueur, masse, durée, volume, vitesse, données, températures), PGCD, PPCM, nombres premiers, décomposition, factorielles. Calcul exact, sans hasard.'),
      cap('Essayer'), group(row('Calcul', t), out));
  }

  /* ---------- personnalité ---------- */
  function perso(el) {
    const P = conf.perso, u = (k, f) => (x) => { P[k] = f ? f(x) : x; save(); };
    el.append(cap('Identité'), group(txt('Nom', () => P.nom, u('nom'), 'Blop', 24), area(() => P.bio, u('bio'), 'Présentation', 'Présentation (utilisée par {bio})', 2), area(() => P.salut, u('salut'), 'Message d\'accueil', 'Phrase sous « Que puis-je faire pour toi ? »', 2)),
      cap('Suggestions de l\'accueil'), group(area(() => (P.suggestions || []).join('\n'), u('suggestions', (x) => x.split('\n').map((w) => w.trim()).filter(Boolean).slice(0, 4)), 'Une par ligne (4 max). Vide = suggestions par défaut.', '', 3)),
      cap('Caractère'), group(sel('Émojis', [[0, 'Jamais'], [1, 'Parfois'], [2, 'Souvent']], () => P.emojis, u('emojis', Number)), rng('Créativité', 0, 0.6, 0.05, () => P.creativite, u('creativite')), LOCAL ? null : rng('Exigence', 0, 1, 0.05, () => P.precision, u('precision')), LOCAL ? null : sw('Bavardage de base', () => P.base !== false, u('base'))));
    if (LOCAL) { el.append(foot('Créativité : quand il ne sait pas, il invente parfois une phrase avec ce qu\'il a lu.'), cap('Quand il ne sait pas'), group(area(() => (P.inconnu || []).join('\n'), u('inconnu', (x) => x.split('\n').map((w) => w.trim()).filter(Boolean).slice(0, 20)), 'Une phrase par ligne', '', 3))); return; }
    el.append(
      foot(`Créativité : quand il ne sait pas, il invente parfois une phrase avec ce qu'il a lu. Exigence : plus haut, il ne répond que s'il est sûr. Bavardage de base : ${BASE.length} sujets intégrés (salut, ça va, l'heure, blagues…) ; une leçon avec la même question passe devant.`),
      cap('Quand il ne sait pas'), group(area(() => (P.inconnu || []).join('\n'), u('inconnu', (x) => x.split('\n').map((w) => w.trim()).filter(Boolean).slice(0, 20)), 'Une phrase par ligne', '', 3)),
      cap('Synonymes'), group(area(() => conf.synonymes.map((g) => g.join(', ')).join('\n'), (x) => { conf.synonymes = x.split('\n').map((l) => l.split(',').map((w) => w.trim()).filter(Boolean)).filter((g) => g.length > 1).slice(0, 200); save(); }, 'salut, bonjour, coucou', '', 4)),
      foot('Un groupe par ligne, le premier mot est la référence. Ils l\'aident à comprendre les tournures différentes et servent à inventer ses phrases d\'entraînement.'));
  }

  /* ---------- façon de répondre (Mon Blop) ---------- */
  function style(el) {
    const A = conf.ia, u = (k, f) => (x) => { A[k] = f ? f(x) : x; save(); };
    el.append(cap('Style des réponses'), group(rng('Imagination', 0, 1, 0.05, () => A.temperature, u('temperature')), sel('Longueur max.', [[200, 'Courte'], [400, 'Normale'], [800, 'Longue'], [1500, 'Très longue']], () => A.longueur, u('longueur', Number))),
      foot('Imagination : 0 = toujours la réponse la plus sûre, 1 = plus varié mais plus d\'erreurs.'),
      cap('Mes consignes'), group(area(() => A.miennes, u('miennes', (x) => x.slice(0, 1500)), 'Ex. : Appelle-moi Capitaine. Explique simplement. Réponds toujours avec une touche d\'humour.', 'Ajoutées à sa personnalité à chaque réponse (1 500 caractères max.). Elles passent par le service d\'IA en ligne : rien de secret.', 4)));
  }

  /* ---------- IA complète ---------- */
  function ia(el) {
    const A = conf.ia, u = (k, f) => (x) => { A[k] = f ? f(x) : x; save(); };
    const W = (B.savoir && B.savoir.pages) || [], ev = B.savoir && B.savoir.eval;
    el.append(foot('Un vrai modèle de langage ouvert, téléchargé une fois sur l\'appareil de chaque visiteur qui l\'active, et qui tourne chez lui en privé (gratuit, sans clé). Il garde la personnalité, l\'humeur et les émotions de Blop, s\'appuie sur tes leçons et cherche sur Wikipédia. Les règles, les calculs exacts et les leçons sûres restent prioritaires.'),
      cap('En ligne'), group(sw('IA en ligne (Groq, gratuit)', () => A.serveur !== false, u('serveur')), sel('Messages par visiteur et par heure', [[10, '10'], [20, '20'], [30, '30'], [60, '60'], [120, '120']], () => A.limite || 30, u('limite', Number))),
      foot('Un grand modèle (gpt-oss 120 milliards) sur les serveurs de Groq, via ta fonction Supabase « blop-chat » qui garde la clé secrète. Il répond en premier ; si le quota gratuit du jour est épuisé, Blop passe au modèle de l\'appareil puis au cerveau rapide. Toi (admin) tu n\'as pas de limite. Les messages passent par Groq : rien de privé.'),
      cap('Sur l\'appareil'), group(sw('Modèle sur l\'appareil', () => A.on !== false, u('on')),
        sel('Modèle', [['auto', 'Automatique'], ['standard', 'Standard · LFM3 1,7 md (1,1 Go)'], ['leger', 'Léger · LFM2 700 M (0,5 Go)'], ['mini', 'Mini · LFM2 350 M (0,26 Go)'], ['perso', 'Autre (Hugging Face)']], () => A.modele || 'auto', (x) => { A.modele = x; save(); show('ia'); }),
        A.modele === 'perso' ? txt('Identifiant', () => A.perso, u('perso'), 'onnx-community/…', 120) : null,
        sw('Chercher sur Wikipédia', () => A.wiki !== false, u('wiki')),
        sw('Télécharger d\'office sur ordinateur', () => !!A.auto, u('auto'))),
      foot('Automatique : le standard sur un ordinateur avec carte graphique (WebGPU), le léger sur téléphone (jamais plus gros que le léger sur téléphone). Si l\'app se ferme pendant le chargement (mémoire pleine), Blop passe tout seul au modèle plus petit. Ordinateur sans WebGPU : Qwen3 0,6 md (0,9 Go, sur le processeur, plus lent). Sans « d\'office », chacun l\'active d\'un geste (carte sur l\'accueil ou nom de Blop en haut).'),
      cap('Style des réponses'), group(rng('Imagination', 0, 1, 0.05, () => A.temperature, u('temperature')), sel('Longueur max.', [[200, 'Courte'], [400, 'Normale'], [800, 'Longue'], [1500, 'Très longue']], () => A.longueur, u('longueur', Number))),
      foot('Imagination : 0 = toujours la réponse la plus sûre, 1 = plus varié mais plus d\'erreurs.'),
      cap('Consignes'), group(area(() => A.consignes, u('consignes', (x) => x.slice(0, 2000)), 'Ex. : Tu adores l\'astronomie. Tu finis souvent par une question. Tu ne parles jamais de politique.', 'Ajoutées à sa personnalité à chaque réponse (2 000 caractères max.).', 4)),
      cap('Savoir étudié seul'), group(
        row(W.length ? `${W.length} sujets appris sur Wikipédia${B.savoir.at ? ', ' + ago(B.savoir.at) : ''}` : 'Rien encore : il étudie chaque heure les sujets que les visiteurs abordent.'),
        ev ? row(`Auto-évaluation : il retrouve ${Math.round(ev.ok * 100)} % des sujets appris sans l'IA complète`) : null,
        ...W.slice(0, 8).map((p) => row('· ' + p.t)),
        (() => { const r = make('div', 'row'), i = make('input'), b = make('button', 'btn', 'Étudier'); i.placeholder = 'Un sujet à étudier (ex. Photosynthèse)'; i.maxLength = 120; i.style.flex = '1'; b.addEventListener('click', async () => { const t = i.value.trim(); if (!t) return; await API.seen(t); i.value = ''; B.toast('Ajouté : il l\'étudiera à la prochaine séance'); }); r.append(i, b); return r; })()),
      foot('Chaque heure sur GitHub, il lit sur Wikipédia les sujets abordés (et ceux que tu ajoutes), les retient dans model/savoir.json, puis vérifie qu\'il sait en parler. Ce savoir sert aussi au cerveau rapide.'));
  }

  /* ---------- entraînement ---------- */
  function train(el) {
    const m = B.model, cur = trainHash(B.lessons, conf), next = new Date(); next.setMinutes(17, 0, 0); if (next <= new Date()) next.setHours(next.getHours() + 1);
    const st = make('div', 'stat'), k = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
    if (m) { const pend = B.lessons.filter((l) => classOf(l) && !m.ids.includes('L' + l.id)).length; st.innerHTML = k('v' + m.version, 'version du cerveau') + k(Math.round(m.acc * 1000) / 10 + ' %', 'compréhension') + k(ago(m.at), 'dernier entraînement') + k(m.classes, 'sujets appris') + k((m.samples || 0).toLocaleString('fr-FR'), 'phrases d\'entraînement') + k(m.hash === cur ? '✓' : pend, m.hash === cur ? 'tout est entraîné' : 'leçons en attente'); }
    else st.innerHTML = k('—', 'pas encore entraîné') + k(B.lessons.length, 'leçons') + k(`${next.getHours()} h 17`, 'prochaine séance');
    const cv = make('canvas', 'chart'), hist = (m && m.hist) || [];
    const link = act('Voir l\'entraînement sur GitHub', () => window.open(`https://github.com/${REPO}/actions/workflows/train.yml`, '_blank', 'noopener'));
    el.append(st, cap('Progrès'), group((() => { const r = make('div', 'row col-row'); r.append(cv); return r; })()), foot(`Prochaine séance vers ${next.getHours()} h 17 (chaque heure ; GitHub a parfois du retard).`), group(link),
      make('div', '', '&nbsp;'), cap('Comment il apprend'), group(
        row('1. Tout de suite : chaque leçon est comprise immédiatement (mots, racines, fautes de frappe, synonymes).'),
        row('2. Chaque heure sur GitHub : il invente des milliers de variantes de chaque question et entraîne son réseau de neurones (2 048 entrées → 48 neurones → un par sujet).'),
        row('3. En continu : même sans nouvelle leçon, chaque séance repart du dernier cerveau avec de nouvelles phrases, et ne le remplace que s\'il comprend mieux des phrases jamais vues.')),
      foot('Les leçons et réglages sont lisibles publiquement (le cerveau est publié dans le dépôt public) : n\'y mets rien de secret.'));
    requestAnimationFrame(() => chart(cv, hist));
  }
  function chart(cv, hist) {
    const w = cv.clientWidth || 300, h = cv.clientHeight || 170, d = Math.min(2, devicePixelRatio || 1); cv.width = w * d; cv.height = h * d; const x = cv.getContext('2d'); x.scale(d, d);
    const css = getComputedStyle(document.documentElement), t2 = css.getPropertyValue('--text3').trim(), sep = css.getPropertyValue('--sep').trim();
    x.font = '11px -apple-system,system-ui,sans-serif'; x.fillStyle = t2; x.strokeStyle = sep;
    for (const v of [0.5, 0.75, 1]) { const y = 8 + (1 - (v - 0.5) / 0.5) * (h - 28); x.beginPath(); x.moveTo(36, y); x.lineTo(w, y); x.stroke(); x.fillText(Math.round(v * 100) + ' %', 0, y + 4); }
    if (!hist.length) { x.fillText('Les séances apparaîtront ici.', 44, h / 2); return; }
    const X = (i) => 40 + (hist.length === 1 ? (w - 44) / 2 : (i / (hist.length - 1)) * (w - 44)), Y = (v) => 8 + (1 - (Math.max(0.5, v) - 0.5) / 0.5) * (h - 28);
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(10,132,255,.25)'); g.addColorStop(1, 'rgba(10,132,255,0)');
    x.beginPath(); hist.forEach((p, i) => (i ? x.lineTo(X(i), Y(p.acc)) : x.moveTo(X(i), Y(p.acc)))); x.lineTo(X(hist.length - 1), h - 20); x.lineTo(X(0), h - 20); x.fillStyle = g; x.fill();
    x.strokeStyle = '#0a84ff'; x.lineWidth = 2; x.beginPath(); hist.forEach((p, i) => (i ? x.lineTo(X(i), Y(p.acc)) : x.moveTo(X(i), Y(p.acc)))); x.stroke();
    hist.forEach((p, i) => { if (p.kind !== 'nouveau') return; x.fillStyle = '#ff9500'; x.beginPath(); x.arc(X(i), Y(p.acc), 3.5, 0, Math.PI * 2); x.fill(); });
    x.fillStyle = '#ff9500'; x.fillText('● nouvelles leçons', 40, h - 4); x.fillStyle = '#0a84ff'; x.fillText('— entraînement continu', 150, h - 4);
  }

  paintNav(); if (view) show(view); if (!LOCAL) loadMisses().then(paintNav);
  window.__studio = { show, close };
  return { close };
}
