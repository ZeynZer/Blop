// Blop — apparence : une gelée vivante dessinée au canvas (forme, couleurs, yeux, bouche, accessoire, halo de l'émotion).
// drawBlop(ctx, taille, look, émotion, temps, état) ; BlopView : canvas animé (clignements, respiration, bouche qui parle).
export const FORMES = [['goutte', 'Goutte'], ['rond', 'Bulle'], ['carre', 'Cube mou'], ['etoile', 'Étoile'], ['nuage', 'Nuage']];
export const YEUX = [['ronds', 'Ronds'], ['ovales', 'Ovales'], ['anime', 'Brillants'], ['pixels', 'Pixels'], ['points', 'Points']];
export const ACCESSOIRES = [['aucun', 'Aucun'], ['antenne', 'Antenne'], ['couronne', 'Couronne'], ['chapeau', 'Chapeau'], ['noeud', 'Nœud'], ['cornes', 'Cornes'], ['aureole', 'Auréole'], ['lunettes', 'Lunettes'], ['casque', 'Casque audio'], ['fleur', 'Fleur']];
export const FACE_YEUX = [['normal', 'Normaux'], ['heureux', 'Rieurs ^^'], ['tristes', 'Tristes'], ['faches', 'Fâchés'], ['grands', 'Écarquillés'], ['coeurs', 'Cœurs'], ['miclos', 'Mi-clos'], ['clin', 'Clin d\'œil']];
export const FACE_BOUCHE = [['neutre', 'Neutre'], ['sourire', 'Sourire'], ['grand', 'Grand sourire'], ['triste', 'Triste'], ['o', 'Surprise'], ['moue', 'Moue'], ['langue', 'Langue']];

function shapeR(forme, a) {
  const s = Math.sin(a), c = Math.cos(a);
  switch (forme) {
    case 'rond': return 1;
    case 'carre': return 0.93 / Math.pow(Math.pow(Math.abs(c), 4) + Math.pow(Math.abs(s), 4), 0.25);
    case 'etoile': return 1 + 0.13 * Math.cos(5 * a + Math.PI / 2);
    case 'nuage': return 1 + 0.07 * Math.cos(7 * a) + 0.03 * Math.cos(3 * a);
    default: return 1 + 0.42 * Math.pow(Math.max(0, -s), 7); // goutte : pointe en haut
  }
}
function heart(ctx, x, y, r) { ctx.beginPath(); ctx.moveTo(x, y + r * 0.9); ctx.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.7, y - r * 1.3, x, y - r * 0.45); ctx.bezierCurveTo(x + r * 0.7, y - r * 1.3, x + r * 1.6, y - r * 0.2, x, y + r * 0.9); ctx.fill(); }
const alpha = (hex, a) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return `rgba(255,255,255,${a})`; const n = parseInt(m[1], 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

export function drawBlop(ctx, S, look, emo, t, st = {}) {
  const L = look || {}, E = emo || { id: 'neutre', couleur: '#7ad7ff', yeux: 'normal', bouche: 'neutre' };
  const g = Math.max(0, Math.min(1, +L.gelee || 0)), R = S * 0.27, cx = S / 2, breath = Math.sin(t * 2.1) * 0.025 * (0.4 + g);
  const hop = E.id === 'joie' ? Math.abs(Math.sin(t * 5)) * S * 0.025 : E.id === 'colere' ? Math.sin(t * 40) * S * 0.004 : 0;
  const cy = S * 0.58 - hop, sx = 1 + breath, sy = 1 - breath;
  ctx.clearRect(0, 0, S, S);
  // halo de l'émotion
  const hal = Math.max(0, Math.min(1, L.halo == null ? 0.6 : +L.halo));
  if (hal > 0) { const hg = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, Math.min(R * 1.9, S - cy - 1, cx - 1)); hg.addColorStop(0, alpha(E.couleur, 0.45 * hal)); hg.addColorStop(1, alpha(E.couleur, 0)); ctx.fillStyle = hg; ctx.fillRect(0, 0, S, S); }
  // ombre au sol
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(cx, S * 0.58 + R * 1.02, R * 0.85 * (1 - hop / S * 4), R * 0.14, 0, 0, Math.PI * 2); ctx.fill();
  // corps
  const pts = [], N = 72;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, w = 1 + g * (0.035 * Math.sin(3 * a + t * 2.2) + 0.025 * Math.sin(5 * a - t * 3.1));
    let r = R * shapeR(L.forme, a) * w, y = Math.sin(a) * r * sy; if (y > 0) y *= 0.9;
    pts.push([cx + Math.cos(a) * r * sx, cy + y]);
  }
  const body = new Path2D(); body.moveTo((pts[0][0] + pts[N - 1][0]) / 2, (pts[0][1] + pts[N - 1][1]) / 2);
  for (let i = 0; i < N; i++) { const p = pts[i], q = pts[(i + 1) % N]; body.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
  const bg = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.45, R * 0.1, cx, cy, R * 1.25); bg.addColorStop(0, L.c1 || '#5b8cff'); bg.addColorStop(1, L.c2 || '#b46bff');
  ctx.save(); ctx.shadowColor = alpha(E.couleur, 0.8); ctx.shadowBlur = S * 0.06 * hal; ctx.fillStyle = bg; ctx.fill(body); ctx.restore();
  // brillance
  const br = Math.max(0, Math.min(1, L.brillance == null ? 0.6 : +L.brillance));
  if (br > 0) { ctx.save(); ctx.clip(body); ctx.fillStyle = `rgba(255,255,255,${0.32 * br})`; ctx.beginPath(); ctx.ellipse(cx - R * 0.38, cy - R * 0.5, R * 0.42, R * 0.24, -0.6, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = `rgba(255,255,255,${0.7 * br})`; ctx.beginPath(); ctx.arc(cx - R * 0.55, cy - R * 0.6, R * 0.07, 0, Math.PI * 2); ctx.fill(); const rim = ctx.createLinearGradient(0, cy + R * 0.4, 0, cy + R); rim.addColorStop(0, 'rgba(255,255,255,0)'); rim.addColorStop(1, `rgba(255,255,255,${0.18 * br})`); ctx.fillStyle = rim; ctx.fillRect(cx - R * 1.5, cy, R * 3, R * 1.2); ctx.restore(); }
  const topY = cy - R * shapeR(L.forme, -Math.PI / 2) * sy;
  // visage
  const ex = R * 0.36 * (+L.ecartYeux || 1), ey = cy - R * 0.06, er = R * 0.14 * (+L.tailleYeux || 1), pup = L.pupilles || '#10122a';
  const blink = st.blink || 0, lx = (st.lookX || 0) * er * 0.35, ly = (st.lookY || 0) * er * 0.3;
  const face = E.yeux || 'normal';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const baseEye = (x, y, k) => {
    const r = er * k, sq = Math.max(0.08, 1 - blink);
    ctx.save(); ctx.translate(x, y); ctx.scale(1, sq);
    switch (L.yeux) {
      case 'ovales': ctx.fillStyle = pup; ctx.beginPath(); ctx.ellipse(lx * 0.5, ly * 0.5, r * 0.6, r * 1.05, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-r * 0.18 + lx * 0.5, -r * 0.45, r * 0.22, 0, Math.PI * 2); ctx.fill(); break;
      case 'anime': ctx.fillStyle = pup; ctx.beginPath(); ctx.ellipse(lx * 0.4, ly * 0.4, r * 0.85, r * 1.15, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = alpha(E.couleur, 0.9); ctx.beginPath(); ctx.ellipse(lx * 0.4, r * 0.35 + ly * 0.4, r * 0.6, r * 0.55, 0, 0, Math.PI); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.45, r * 0.3, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(r * 0.3, r * 0.25, r * 0.14, 0, Math.PI * 2); ctx.fill(); break;
      case 'pixels': ctx.fillStyle = pup; ctx.fillRect(-r * 0.7 + lx * 0.5, -r * 0.7 + ly * 0.5, r * 1.4, r * 1.4); ctx.fillStyle = '#fff'; ctx.fillRect(-r * 0.5 + lx * 0.5, -r * 0.5 + ly * 0.5, r * 0.45, r * 0.45); break;
      case 'points': ctx.fillStyle = pup; ctx.beginPath(); ctx.arc(lx * 0.5, ly * 0.5, r * 0.45, 0, Math.PI * 2); ctx.fill(); break;
      default: ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = pup; ctx.beginPath(); ctx.arc(lx, ly, r * 0.55, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(lx - r * 0.2, ly - r * 0.22, r * 0.18, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  };
  const arcEye = (x, y, up) => { ctx.strokeStyle = pup; ctx.lineWidth = er * 0.42; ctx.beginPath(); if (up) ctx.arc(x, y + er * 0.35, er * 0.75, Math.PI * 1.15, Math.PI * 1.85); else ctx.arc(x, y - er * 0.5, er * 0.75, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke(); };
  const brow = (x, y, dir) => { ctx.strokeStyle = pup; ctx.lineWidth = er * 0.3; ctx.beginPath(); ctx.moveTo(x - er * 0.9, y - er * 1.5 - dir * er * 0.35); ctx.lineTo(x + er * 0.9, y - er * 1.5 + dir * er * 0.35); ctx.stroke(); };
  for (const side of [-1, 1]) {
    const x = cx + side * ex;
    if (face === 'heureux' || (face === 'clin' && side === 1)) arcEye(x, ey, true);
    else if (face === 'coeurs') { ctx.fillStyle = '#ff4f9a'; heart(ctx, x, ey, er * (0.95 + 0.12 * Math.sin(t * 6))); }
    else if (face === 'miclos') { ctx.strokeStyle = pup; ctx.lineWidth = er * 0.35; ctx.beginPath(); ctx.moveTo(x - er * 0.8, ey + er * 0.1); ctx.quadraticCurveTo(x, ey + er * 0.55, x + er * 0.8, ey + er * 0.1); ctx.stroke(); }
    else {
      baseEye(x, ey, face === 'grands' ? 1.35 : face === 'tristes' ? 0.85 : 1);
      if (face === 'tristes') brow(x, ey, side * 1); if (face === 'faches') brow(x, ey, -side * 1.3);
    }
  }
  // joues
  if (L.joues !== false) { ctx.fillStyle = `rgba(255,110,170,${E.id === 'amour' ? 0.55 : E.id === 'joie' ? 0.38 : 0.25})`; for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + side * ex * 1.35, ey + er * 1.4, er * 0.7, er * 0.38, 0, 0, Math.PI * 2); ctx.fill(); } }
  // bouche
  if (L.bouche !== false) {
    const my = cy + R * 0.3, mw = R * 0.22, talk = st.talk || 0; ctx.strokeStyle = pup; ctx.fillStyle = pup; ctx.lineWidth = er * 0.3;
    const m = E.bouche || 'neutre';
    if (talk > 0.05) { ctx.beginPath(); ctx.ellipse(cx, my, mw * 0.55, mw * (0.15 + 0.5 * talk), 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ff6f91'; ctx.beginPath(); ctx.ellipse(cx, my + mw * 0.3 * talk, mw * 0.32, mw * 0.18 * talk, 0, 0, Math.PI * 2); ctx.fill(); }
    else if (m === 'sourire') { ctx.beginPath(); ctx.arc(cx, my - mw * 0.6, mw, Math.PI * 0.2, Math.PI * 0.8); ctx.stroke(); }
    else if (m === 'grand' || m === 'langue') { ctx.beginPath(); ctx.moveTo(cx - mw, my - mw * 0.15); ctx.quadraticCurveTo(cx, my + mw * 1.3, cx + mw, my - mw * 0.15); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ff6f91'; ctx.beginPath(); ctx.ellipse(cx + (m === 'langue' ? mw * 0.25 : 0), my + mw * (m === 'langue' ? 0.55 : 0.35), mw * 0.42, mw * (m === 'langue' ? 0.42 : 0.22), 0, 0, Math.PI * 2); ctx.fill(); }
    else if (m === 'triste') { ctx.beginPath(); ctx.arc(cx, my + mw * 0.75, mw * 0.8, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke(); }
    else if (m === 'o') { ctx.beginPath(); ctx.ellipse(cx, my, mw * 0.32, mw * 0.42, 0, 0, Math.PI * 2); ctx.fill(); }
    else if (m === 'moue') { ctx.beginPath(); ctx.moveTo(cx - mw * 0.7, my + mw * 0.1); ctx.quadraticCurveTo(cx - mw * 0.35, my - mw * 0.25, cx, my + mw * 0.05); ctx.quadraticCurveTo(cx + mw * 0.35, my + mw * 0.3, cx + mw * 0.7, my - mw * 0.05); ctx.stroke(); }
    else { ctx.beginPath(); ctx.moveTo(cx - mw * 0.5, my); ctx.quadraticCurveTo(cx, my + mw * 0.18, cx + mw * 0.5, my); ctx.stroke(); }
  }
  // accessoire
  const ac = L.couleurAcc || '#ffc247', A = L.accessoire || 'aucun'; ctx.fillStyle = ac; ctx.strokeStyle = ac;
  if (A === 'antenne') { const sw = Math.sin(t * 2.6) * R * 0.12 * (0.5 + g); ctx.lineWidth = R * 0.05; ctx.beginPath(); ctx.moveTo(cx, topY + R * 0.06); ctx.quadraticCurveTo(cx + sw * 0.3, topY - R * 0.3, cx + sw, topY - R * 0.5); ctx.stroke(); ctx.save(); ctx.shadowColor = ac; ctx.shadowBlur = R * 0.4; ctx.beginPath(); ctx.arc(cx + sw, topY - R * 0.55, R * 0.1, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
  else if (A === 'couronne') { const w = R * 0.55, y = topY + R * 0.12; ctx.beginPath(); ctx.moveTo(cx - w, y); ctx.lineTo(cx - w, y - R * 0.3); ctx.lineTo(cx - w * 0.5, y - R * 0.12); ctx.lineTo(cx, y - R * 0.42); ctx.lineTo(cx + w * 0.5, y - R * 0.12); ctx.lineTo(cx + w, y - R * 0.3); ctx.lineTo(cx + w, y); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ff4f9a'; ctx.beginPath(); ctx.arc(cx, y - R * 0.12, R * 0.06, 0, Math.PI * 2); ctx.fill(); }
  else if (A === 'chapeau') { const y = topY + R * 0.18; ctx.fillRect(cx - R * 0.7, y - R * 0.08, R * 1.4, R * 0.12); ctx.fillRect(cx - R * 0.42, y - R * 0.62, R * 0.84, R * 0.58); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(cx - R * 0.42, y - R * 0.18, R * 0.84, R * 0.1); }
  else if (A === 'noeud') { const y = topY + R * 0.12, x = cx + R * 0.35; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - R * 0.32, y - R * 0.2); ctx.lineTo(x - R * 0.32, y + R * 0.2); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + R * 0.32, y - R * 0.2); ctx.lineTo(x + R * 0.32, y + R * 0.2); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.arc(x, y, R * 0.08, 0, Math.PI * 2); ctx.fill(); }
  else if (A === 'cornes') { for (const s of [-1, 1]) { const x = cx + s * R * 0.42, y = cy - R * 0.72; ctx.beginPath(); ctx.moveTo(x - R * 0.12, y + R * 0.12); ctx.quadraticCurveTo(x + s * R * 0.05, y - R * 0.2, x + s * R * 0.2, y - R * 0.35); ctx.quadraticCurveTo(x + s * R * 0.08, y, x + R * 0.12, y + R * 0.12); ctx.closePath(); ctx.fill(); } }
  else if (A === 'aureole') { ctx.save(); ctx.shadowColor = ac; ctx.shadowBlur = R * 0.3; ctx.lineWidth = R * 0.07; ctx.beginPath(); ctx.ellipse(cx, topY - R * 0.25 + Math.sin(t * 2) * R * 0.04, R * 0.45, R * 0.12, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
  else if (A === 'lunettes') { ctx.lineWidth = er * 0.22; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + s * ex, ey, er * 1.45, 0, Math.PI * 2); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(cx - ex + er * 1.45, ey); ctx.lineTo(cx + ex - er * 1.45, ey); ctx.stroke(); }
  else if (A === 'casque') { ctx.lineWidth = R * 0.09; ctx.beginPath(); ctx.arc(cx, cy - R * 0.05, R * 1.02, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke(); for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + s * R * 0.98, cy - R * 0.05, R * 0.14, R * 0.26, 0, 0, Math.PI * 2); ctx.fill(); } }
  else if (A === 'fleur') { const x = cx + R * 0.45, y = topY + R * 0.22; for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + t * 0.4; ctx.beginPath(); ctx.arc(x + Math.cos(a) * R * 0.13, y + Math.sin(a) * R * 0.13, R * 0.1, 0, Math.PI * 2); ctx.fill(); } ctx.fillStyle = '#fff3a8'; ctx.beginPath(); ctx.arc(x, y, R * 0.08, 0, Math.PI * 2); ctx.fill(); }
  // petites particules de l'émotion
  ctx.save(); ctx.font = `800 ${Math.round(R * 0.32)}px system-ui,sans-serif`; ctx.textAlign = 'center';
  for (let k = 0; k < 3; k++) {
    const ph = (t * 0.5 + k / 3) % 1, x = cx + R * (0.85 + 0.15 * k) * (k % 2 ? -1 : 1), y = cy - R * 0.4 - ph * R * 0.9; ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.9;
    if (E.id === 'amour') { ctx.fillStyle = '#ff7ac8'; heart(ctx, x, y, R * 0.09); }
    else if (E.id === 'fatigue') { ctx.fillStyle = '#c9d2ff'; ctx.fillText('z', x, y); }
    else if (E.id === 'colere') { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(x, y, R * (0.05 + 0.06 * ph), 0, Math.PI * 2); ctx.fill(); }
    else if (E.id === 'joie') { ctx.fillStyle = '#fff6b0'; ctx.fillText('✦', x, y); }
    else if (E.id === 'surprise' && k === 0) { ctx.fillStyle = E.couleur; ctx.fillText('!', cx + R * 0.95, cy - R * 0.75); }
    else if (E.id === 'tristesse' && k === 0) { ctx.fillStyle = '#8fd0ff'; ctx.beginPath(); ctx.ellipse(cx + ex + er * 0.3, ey + er + ph * R * 0.4, er * 0.18, er * 0.28, 0, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();
}

export class BlopView {
  constructor(canvas) {
    this.c = canvas; this.ctx = canvas.getContext('2d'); this.look = {}; this.emo = null; this.talkUntil = 0; this.nextBlink = 1.5; this.blinkAt = -9; this.on = false;
    this.ro = new ResizeObserver(() => this.fit()); this.ro.observe(canvas); this.fit();
    this.io = new IntersectionObserver((e) => { this.visible = e[0].isIntersecting; if (this.visible) this.start(); }); this.io.observe(canvas);
  }
  fit() { const w = Math.max(40, this.c.clientWidth || 160), d = Math.min(2, window.devicePixelRatio || 1); this.S = w; this.c.width = Math.round(w * d); this.c.height = Math.round(w * d); this.ctx.setTransform(d, 0, 0, d, 0, 0); this.frame(performance.now()); }
  set(look, emo) { this.look = look || {}; this.emo = emo; this.frame(performance.now()); }
  say(chars) { this.talkUntil = performance.now() + Math.min(4000, 300 + chars * 35); this.start(); }
  start() { if (this.on || !this.visible) return; this.on = true; const loop = (now) => { if (!this.on) return; if (!this.visible || !this.c.isConnected) { this.on = false; return; } this.frame(now); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  frame(now) {
    const t = now / 1000; if (t > this.nextBlink) { this.blinkAt = t; this.nextBlink = t + 2 + Math.random() * 3.5; }
    const b = t - this.blinkAt, blink = b < 0.16 ? Math.sin((b / 0.16) * Math.PI) : 0;
    const talk = now < this.talkUntil ? 0.5 + 0.5 * Math.sin(t * 22) * Math.sin(t * 7.3) : 0;
    drawBlop(this.ctx, this.S, this.look, this.emo, t, { blink, talk, lookX: Math.sin(t * 0.7) * 0.6, lookY: Math.sin(t * 0.43) * 0.4 });
  }
  destroy() { this.on = false; this.ro.disconnect(); this.io.disconnect(); }
}
