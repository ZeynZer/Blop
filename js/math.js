// Blop — capacités mathématiques (sans eval) : calcul en français ou en symboles, fonctions, équations à une inconnue,
// pourcentages, conversions d'unités, nombres premiers, PGCD / PPCM, décomposition. Fonctionne sous Node et dans le navigateur.
// solve(texte, réglages) → null (pas des maths) ou { text, steps: [..], value }.
export const MATH_DEFAULT = { on: true, fonctions: true, equations: true, conversions: true, premiers: true, etapes: true, decimales: 6 };

const strip = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ');

export function fmtNum(v, dec = 6) {
  if (!Number.isFinite(v)) return Number.isNaN(v) ? 'indéfini' : v > 0 ? 'l\'infini' : 'moins l\'infini';
  if (Math.abs(v) >= 1e15 || (v !== 0 && Math.abs(v) < 1e-6)) return v.toExponential(4).replace('.', ',').replace('e+', ' × 10^').replace('e-', ' × 10^-');
  const r = Number(v.toFixed(Math.max(0, Math.min(12, dec))));
  const [i, d] = String(Math.abs(r)).split('.');
  return (r < 0 ? '−' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (d ? ',' + d : '');
}

/* ---------- mots français → symboles ---------- */
const WORDS = [
  [/\bracines? carrees? (de |d )?/g, ' sqrt '], [/\bracines? cubiques? (de |d )?/g, ' cbrt '], [/\bracines? (de |d )?/g, ' sqrt '],
  [/\bvaleur absolue (de |d )?/g, ' abs '], [/\blogarithme neperien (de |d )?/g, ' ln '], [/\blogarithme (de |d )?/g, ' log '],
  [/\bexponentielle (de |d )?/g, ' exp '], [/\barrondi (de |d )?/g, ' round '], [/\bpartie entiere (de |d )?/g, ' floor '],
  [/\bcosinus (de |d )?/g, ' cos '], [/\bsinus (de |d )?/g, ' sin '], [/\btangente (de |d )?/g, ' tan '], [/\bfactorielle (de |d )?/g, ' fact '],
  [/\bau carre\b/g, ' ^ 2 '], [/\bau cube\b/g, ' ^ 3 '], [/\b(a la )?puissance\b/g, ' ^ '], [/\bexposant\b/g, ' ^ '],
  [/\bmultiplie(e|s)? par\b/g, ' * '], [/\bfois\b/g, ' * '], [/\bdivise(e|s)? par\b/g, ' / '], [/\bsur\b/g, ' / '],
  [/\bplus\b/g, ' + '], [/\bmoins\b/g, ' - '], [/\bmodulo\b/g, ' mod '], [/\begale?s?\b/g, ' = '], [/\bpour ?cent\b/g, ' % '],
  [/\bpi\b/g, ' pi '], [/(\d)\s*x\s*(\d)/g, '$1 * $2'], [/×/g, ' * '], [/÷/g, ' / '], [/[−–]/g, ' - '], [/²/g, ' ^ 2 '], [/³/g, ' ^ 3 '], [/√/g, ' sqrt '],
];
const FUN = { sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, ln: Math.log, log: Math.log10, exp: Math.exp, round: Math.round, floor: Math.floor, ceil: Math.ceil, sin: Math.sin, cos: Math.cos, tan: Math.tan, fact: (n) => fact(n) };
const FUN_NAME = { sqrt: '√', cbrt: '∛', abs: '|·|', ln: 'ln', log: 'log', exp: 'exp', round: 'arrondi', floor: 'partie entière', ceil: 'plafond', sin: 'sin', cos: 'cos', tan: 'tan', fact: 'factorielle' };
const ADV = new Set(['ln', 'log', 'exp', 'sin', 'cos', 'tan', 'cbrt']);
function fact(n) { if (n < 0 || n !== Math.floor(n) || n > 170) return NaN; let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; }

/* ---------- lecture : texte → jetons ---------- */
function lex(s) {
  const out = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === ' ') { i++; continue; }
    const num = /^(\d+(?:[.,]\d+)?)/.exec(s.slice(i));
    if (num) { out.push({ t: 'n', v: parseFloat(num[1].replace(',', '.')) }); i += num[1].length; continue; }
    const w = /^[a-z]+/.exec(s.slice(i));
    if (w) { out.push({ t: 'w', v: w[0] }); i += w[0].length; continue; }
    if ('+-*/^()!%=,'.includes(c)) { out.push({ t: 'o', v: c }); i++; continue; }
    out.push({ t: 'x', v: c }); i++;
  }
  return out;
}

// La plus longue suite de jetons « mathématiques » (le reste de la phrase est ignoré). La virgule séparant deux nombres sert de décimale.
function mathRun(toks, allowX) {
  const ok = (k) => k.t === 'n' || k.t === 'o' || (k.t === 'w' && (FUN[k.v] || k.v === 'pi' || k.v === 'e' || k.v === 'mod' || (allowX && k.v === 'x') || k.v === 'pctde'));
  let best = null;
  for (let i = 0; i < toks.length; i++) {
    if (!ok(toks[i])) continue;
    let j = i; while (j < toks.length && ok(toks[j])) j++;
    const run = toks.slice(i, j); while (run.length && run[run.length - 1].t === 'o' && !')!%'.includes(run[run.length - 1].v)) run.pop();
    while (run.length && run[0].t === 'o' && !'(-'.includes(run[0].v)) run.shift();
    const hasNum = run.some((k) => k.t === 'n' || (k.t === 'w' && k.v === 'pi')), hasOp = run.some((k) => (k.t === 'o' && '+-*/^!%='.includes(k.v)) || (k.t === 'w' && (FUN[k.v] || k.v === 'mod' || k.v === 'pctde')));
    if (hasNum && hasOp && (!best || run.length > best.length)) best = run;
    i = j;
  }
  return best;
}

/* ---------- analyse : descente récursive (priorités usuelles, ^ à droite, multiplication implicite) ---------- */
function parse(toks) {
  let p = 0, depth = 0;
  const peek = () => toks[p], eat = (v) => { const k = toks[p]; if (k && k.t === 'o' && k.v === v) { p++; return true; } return false; };
  const fail = () => { throw new Error('syntaxe'); };
  function expr() { let a = term(); for (;;) { if (eat('+')) a = { op: '+', a, b: term() }; else if (eat('-')) a = { op: '-', a, b: term() }; else return a; } }
  function term() {
    let a = unary();
    for (;;) {
      if (eat('*')) a = { op: '*', a, b: unary() };
      else if (eat('/')) a = { op: '/', a, b: unary() };
      else if (peek() && peek().t === 'w' && peek().v === 'mod') { p++; a = { op: 'mod', a, b: unary() }; }
      else if (peek() && peek().t === 'w' && peek().v === 'pctde') { p++; a = { op: 'pct', a, b: unary() }; }
      else if (peek() && (peek().t === 'n' || (peek().t === 'w' && peek().v !== 'mod' && peek().v !== 'pctde') || (peek().t === 'o' && peek().v === '('))) a = { op: '*', a, b: unary(), imp: true };
      else return a;
    }
  }
  function unary() { if (eat('-')) return { op: 'neg', a: unary() }; if (eat('+')) return unary(); return power(); }
  function power() { const a = postfix(); if (eat('^')) return { op: '^', a, b: unary() }; return a; }
  function postfix() {
    let a = primary();
    for (;;) {
      if (eat('!')) a = { op: 'fn', f: 'fact', a };
      else if (eat('%')) a = { op: '/', a, b: { n: 100 } };
      else return a;
    }
  }
  function primary() {
    if (++depth > 200) fail();
    const k = toks[p++]; if (!k) fail();
    if (k.t === 'n') return { n: k.v };
    if (k.t === 'o' && k.v === '(') { const e = expr(); if (!eat(')')) fail(); depth--; return e; }
    if (k.t === 'w') {
      if (k.v === 'pi') return { n: Math.PI, name: 'π' };
      if (k.v === 'e') return { n: Math.E, name: 'e' };
      if (k.v === 'x') return { x: true };
      if (FUN[k.v]) { const arg = eat('(') ? (() => { const e = expr(); if (!eat(')')) fail(); return e; })() : power(); depth--; return { op: 'fn', f: k.v, a: arg }; }
    }
    fail();
  }
  const tree = expr(); if (p !== toks.length) fail(); return tree;
}

function evalT(t, x, conf, steps) {
  if ('n' in t) return t.n;
  if (t.x) { if (x === undefined) throw new Error('inconnue'); return x; }
  const A = evalT(t.a, x, conf, steps);
  if (t.op === 'neg') return -A;
  if (t.op === 'fn') {
    if (!conf.fonctions && t.f !== 'sqrt' && t.f !== 'fact' && t.f !== 'abs') throw new Error('fonction');
    const r = FUN[t.f](conf.deg && ['sin', 'cos', 'tan'].includes(t.f) ? A * Math.PI / 180 : A);
    if (steps) steps.push(`${FUN_NAME[t.f]}(${fmtNum(A, conf.decimales)}) = ${fmtNum(r, conf.decimales)}`);
    return r;
  }
  const B = evalT(t.b, x, conf, steps); let r;
  switch (t.op) {
    case '+': r = A + B; break; case '-': r = A - B; break; case '*': r = A * B; break; case '/': r = A / B; break;
    case '^': r = Math.pow(A, B); break; case 'mod': r = ((A % B) + B) % B; break; case 'pct': r = A / 100 * B; break;
  }
  if (steps) { const sym = { '+': '+', '-': '−', '*': '×', '/': '÷', '^': '^', mod: 'modulo', pct: '% de' }[t.op]; steps.push(`${fmtNum(A, conf.decimales)} ${sym} ${fmtNum(B, conf.decimales)} = ${fmtNum(r, conf.decimales)}`); }
  return r;
}
const usesAdv = (t) => !!t && (('f' in t && ADV.has(t.f)) || usesAdv(t.a) || usesAdv(t.b));
const hasX = (t) => !!t && (t.x || hasX(t.a) || hasX(t.b));

/* ---------- équations à une inconnue x ---------- */
function solveEq(L, R, conf) {
  const f = (x) => evalT(L, x, conf) - evalT(R, x, conf), d = conf.decimales;
  const f0 = f(0), f1 = f(1), f2 = f(2), f3 = f(3), fm = f(-1), near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  const poly = (ts, d) => ts.filter(([k]) => Math.abs(k) > 1e-12).map(([k, v], i) => { const m = Math.abs(k), sg = k < 0 ? (i ? ' − ' : '−') : i ? ' + ' : ''; return sg + (v && Math.abs(m - 1) < 1e-12 ? '' : fmtNum(m, d)) + v; }).join('') || '0';
  if (near(f2 - f1, f1 - f0) && near(f3 - f2, f1 - f0) && near(f0 - fm, f1 - f0)) {
    const a = f1 - f0, b = f0;
    if (near(a, 0)) return near(b, 0) ? { text: 'Tous les nombres sont solutions (l\'égalité est toujours vraie).', steps: [] } : { text: 'Aucune solution : l\'égalité est impossible.', steps: [] };
    const x = -b / a;
    return { text: `x = ${fmtNum(x, d)}`, value: x, steps: [`On ramène tout d'un côté : ${poly([[a, 'x'], [b, '']], d)} = 0`, `${fmtNum(a, d)}·x = ${fmtNum(-b, d)}`, `x = ${fmtNum(-b, d)} ÷ ${fmtNum(a, d)} = ${fmtNum(x, d)}`] };
  }
  const a = (f1 - 2 * f0 + fm) / 2, b = (f1 - fm) / 2, c = f0;
  if (!near(a, 0) && near(a * 4 + b * 2 + c, f2) && near(a * 9 + b * 3 + c, f3)) {
    const D = b * b - 4 * a * c, st = [`Équation du second degré : ${poly([[a, 'x²'], [b, 'x'], [c, '']], d)} = 0`, `Discriminant Δ = b² − 4ac = ${fmtNum(D, d)}`];
    if (D < -1e-12) return { text: 'Aucune solution réelle (Δ < 0).', steps: st };
    if (Math.abs(D) <= 1e-12) { const x = -b / (2 * a); st.push(`Δ = 0 : une seule solution x = −b ÷ 2a`); return { text: `x = ${fmtNum(x, d)}`, value: x, steps: st }; }
    const s = Math.sqrt(D), x1 = (-b - s) / (2 * a), x2 = (-b + s) / (2 * a);
    st.push('Δ > 0 : deux solutions x = (−b ± √Δ) ÷ 2a');
    return { text: `x = ${fmtNum(Math.min(x1, x2), d)} ou x = ${fmtNum(Math.max(x1, x2), d)}`, value: [x1, x2], steps: st };
  }
  // autre forme : méthode de Newton depuis plusieurs départs
  const sols = [];
  for (const x0 of [-100, -10, -3, -1, 0.5, 1, 3, 10, 100]) {
    let x = x0;
    for (let i = 0; i < 80; i++) { const y = f(x), h = 1e-6 * Math.max(1, Math.abs(x)), dy = (f(x + h) - y) / h; if (!Number.isFinite(dy) || dy === 0) break; const nx = x - y / dy; if (!Number.isFinite(nx)) break; if (Math.abs(nx - x) < 1e-12) { x = nx; break; } x = nx; }
    if (Number.isFinite(x) && Math.abs(f(x)) < 1e-8 && !sols.some((s) => Math.abs(s - x) < 1e-6)) sols.push(x);
  }
  if (!sols.length) return { text: 'Je n\'ai pas trouvé de solution.', steps: ['Recherche numérique (méthode de Newton) sans résultat.'] };
  sols.sort((p, q) => p - q);
  return { text: sols.map((s) => `x ≈ ${fmtNum(s, d)}`).join(' ou '), value: sols, steps: ['Recherche numérique (méthode de Newton, plusieurs points de départ).'] };
}

/* ---------- conversions ---------- */
const UNITS = {
  longueur: { km: 1000, kilometre: 1000, m: 1, metre: 1, dm: 0.1, cm: 0.01, centimetre: 0.01, mm: 0.001, millimetre: 0.001, mile: 1609.344, miles: 1609.344, pied: 0.3048, pieds: 0.3048, pouce: 0.0254, pouces: 0.0254, yard: 0.9144 },
  masse: { t: 1e6, tonne: 1e6, kg: 1000, kilo: 1000, kilogramme: 1000, g: 1, gramme: 1, mg: 0.001, milligramme: 0.001, livre: 453.59237, livres: 453.59237, lb: 453.59237, once: 28.349523, onces: 28.349523 },
  duree: { an: 31557600, annee: 31557600, ans: 31557600, annees: 31557600, semaine: 604800, semaines: 604800, jour: 86400, jours: 86400, j: 86400, h: 3600, heure: 3600, heures: 3600, min: 60, minute: 60, minutes: 60, s: 1, seconde: 1, secondes: 1, ms: 0.001 },
  volume: { m3: 1000, l: 1, litre: 1, litres: 1, dl: 0.1, cl: 0.01, ml: 0.001, gallon: 3.785411784, gallons: 3.785411784 },
  vitesse: { 'km/h': 1 / 3.6, 'm/s': 1, kmh: 1 / 3.6, noeud: 0.514444, noeuds: 0.514444, mph: 0.44704 },
  donnees: { o: 1, octet: 1, octets: 1, ko: 1e3, mo: 1e6, go: 1e9, to: 1e12, kio: 1024, mio: 1048576, gio: 1073741824 },
};
const TEMP = { c: 'C', celsius: 'C', degres: 'C', f: 'F', fahrenheit: 'F', k: 'K', kelvin: 'K' };
const unitName = (u) => u;
function convert(s, conf) {
  const m = /(-?\d+(?:[.,]\d+)?)\s*(?:degres\s+)?([a-z]+(?:\/[a-z]+|3)?)\s+(?:en|vers|=|->)\s+(?:degres\s+)?([a-z]+(?:\/[a-z]+|3)?)\b/.exec(s);
  if (!m) return null;
  const v = parseFloat(m[1].replace(',', '.')), a = m[2], b = m[3], look = (t, u) => t[u] ?? t[u.replace(/s$/, '')];
  const ta = look(TEMP, a), tb = look(TEMP, b);
  if (ta && tb) {
    const C = ta === 'C' ? v : ta === 'F' ? (v - 32) * 5 / 9 : v - 273.15, r = tb === 'C' ? C : tb === 'F' ? C * 9 / 5 + 32 : C + 273.15;
    return { text: `${fmtNum(v, conf.decimales)} °${ta} = ${fmtNum(r, 2)} °${tb}`.replace('°K', 'K'), value: r, steps: [] };
  }
  for (const [dim, t] of Object.entries(UNITS)) {
    const fa = look(t, a), fb = look(t, b);
    if (fa && fb) { const r = v * fa / fb; return { text: `${fmtNum(v, conf.decimales)} ${unitName(a)} = ${fmtNum(r, conf.decimales)} ${unitName(b)}`, value: r, steps: [`${dim} : 1 ${unitName(a)} = ${fmtNum(fa / fb, 9)} ${unitName(b)}`] }; }
  }
  return null;
}

/* ---------- arithmétique ---------- */
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
function isPrime(n) { if (n < 2 || n !== Math.floor(n)) return false; if (n < 4) return true; if (n % 2 === 0) return false; for (let i = 3; i * i <= n; i += 2) if (n % i === 0) return false; return true; }
function factor(n) { const f = []; let d = 2; while (n > 1 && d * d <= n) { while (n % d === 0) { f.push(d); n /= d; } d += d === 2 ? 1 : 2; } if (n > 1) f.push(n); return f; }
function arith(s, conf) {
  const ints = (s.match(/\d+/g) || []).map(Number);
  if (/\b(pgcd|plus grand diviseur commun)\b/.test(s) && ints.length >= 2) { const r = ints.reduce(gcd); return { text: `PGCD(${ints.join(', ')}) = ${r}`, value: r, steps: ['Algorithme d\'Euclide : on remplace (a, b) par (b, reste de a ÷ b) jusqu\'à un reste nul.'] }; }
  if (/\b(ppcm|plus petit multiple commun)\b/.test(s) && ints.length >= 2) { const r = ints.reduce((a, b) => a / gcd(a, b) * b); return { text: `PPCM(${ints.join(', ')}) = ${fmtNum(r, 0)}`, value: r, steps: ['PPCM(a, b) = a × b ÷ PGCD(a, b)'] }; }
  if (!conf.premiers || ints.length !== 1 || ints[0] > 1e12) return null;
  const n = ints[0];
  if (/\bpremiers?\b/.test(s) && !/\b(decompos|facteur)/.test(s)) {
    if (isPrime(n)) return { text: `Oui, ${fmtNum(n, 0)} est un nombre premier.`, value: true, steps: [`Aucun diviseur entre 2 et √${n} ≈ ${fmtNum(Math.sqrt(n), 2)}.`] };
    const f = factor(n); return { text: `Non, ${fmtNum(n, 0)} n'est pas premier${f.length > 1 ? ` : il est divisible par ${f[0]}` : ''}.`, value: false, steps: n > 1 ? [`${fmtNum(n, 0)} = ${f.join(' × ')}`] : [] };
  }
  if (/\b(decompos\w*|facteurs? premiers?|factorise\w*)\b/.test(s) && n > 1) {
    const f = factor(n), g = {}; for (const p of f) g[p] = (g[p] || 0) + 1;
    return { text: `${fmtNum(n, 0)} = ${Object.entries(g).map(([p, k]) => (k > 1 ? `${p}^${k}` : p)).join(' × ')}`, value: f, steps: [`On divise par 2, 3, 5, 7… tant que possible : ${f.join(' × ')}`] };
  }
  if (/\bdiviseurs?\b/.test(s) && n <= 1e7) { const d = []; for (let i = 1; i * i <= n; i++) if (n % i === 0) { d.push(i); if (i * i !== n) d.push(n / i); } d.sort((a, b) => a - b); return { text: `Diviseurs de ${n} (${d.length}) : ${d.join(', ')}`, value: d, steps: [] }; }
  return null;
}

/* ---------- point d'entrée ---------- */
export function solve(text, conf0) {
  const conf = { ...MATH_DEFAULT, ...(conf0 || {}) };
  if (!conf.on || !text || text.length > 400) return null;
  let s = strip(text).replace(/\s+/g, ' ');
  if (/\bdegres?\b/.test(s) && /\b(sin|cos|tan|sinus|cosinus|tangente)\b/.test(s)) conf.deg = true;
  if (conf.conversions) { const c = convert(s.replace(/\bdegres? /g, ''), conf) || convert(s, conf); if (c) return c; }
  const a = arith(s, conf); if (a) return a;
  for (const [re, to] of WORDS) s = s.replace(re, to);
  s = s.replace(/(\d)\s*,\s*(\d)/g, '$1.$2').replace(/%\s*(?:de|des|du|d)\b/g, ' pctde ').replace(/\s+/g, ' ');
  const wantEq = conf.equations && /=/.test(s) && /(^|[^a-z])x([^a-z]|$)/.test(s);
  const run = mathRun(lex(s), wantEq); if (!run) return null;
  const eq = run.findIndex((k) => k.t === 'o' && k.v === '=');
  try {
    if (eq >= 0) {
      const L = parse(run.slice(0, eq)), R = parse(run.slice(eq + 1));
      if (!hasX(L) && !hasX(R)) {
        const l = evalT(L, undefined, conf), r = evalT(R, undefined, conf), ok = Math.abs(l - r) <= 1e-9 * Math.max(1, Math.abs(l));
        return { text: ok ? `Vrai : les deux côtés valent ${fmtNum(l, conf.decimales)}.` : `Faux : ${fmtNum(l, conf.decimales)} ≠ ${fmtNum(r, conf.decimales)}.`, value: ok, steps: [] };
      }
      if (!conf.equations) return null;
      if ((usesAdv(L) || usesAdv(R)) && !conf.fonctions) return null;
      return solveEq(L, R, conf);
    }
    const t = parse(run); if (hasX(t)) return null;
    if (usesAdv(t) && !conf.fonctions) return { text: 'Mes fonctions avancées (sin, log…) sont désactivées.', steps: [] };
    const steps = [], v = evalT(t, undefined, conf, steps);
    if (Number.isNaN(v)) return { text: 'Ce calcul n\'a pas de résultat (opération impossible).', value: v, steps };
    return { text: fmtNum(v, conf.decimales), value: v, steps: steps.length > 1 && steps.length <= 12 ? steps : [] };
  } catch (e) { return e.message === 'fonction' ? { text: 'Mes fonctions avancées (sin, log…) sont désactivées.', steps: [] } : null; }
}
