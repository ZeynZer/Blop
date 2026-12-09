// Blop — mise en forme des réponses : Markdown sûr (le texte est échappé d'abord) + formules LaTeX rendues par KaTeX.
// md(texte) → HTML ; renderMath(élément) charge KaTeX (une fois, depuis jsdelivr) et dessine les formules.
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KATEX = 'https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/';

// Remplace les morceaux à protéger (code, formules) par des jetons, rendus à la fin.
const DISPLAY = new Set();
function protect(t, store) {
  const tok = (html) => { const k = store.push(html) - 1; if (html.startsWith('<div')) DISPLAY.add(k); return `\u0000${k}\u0000`; };
  const tex = (s, display) => display ? `\n${tok(`<div class="tex d">${esc(s.trim())}</div>`)}\n` : tok(`<span class="tex">${esc(s.trim())}</span>`);
  return t
    .replace(/`([^`\n]+)`/g, (a, c) => tok(`<code>${esc(c)}</code>`))
    .replace(/\$\$([\s\S]+?)\$\$/g, (a, s) => tex(s, true))
    .replace(/\\\[([\s\S]+?)\\\]/g, (a, s) => tex(s, true))
    .replace(/\\begin\{(\w+\*?)\}([\s\S]+?)\\end\{\1\}/g, (a) => tex(a, true))
    .replace(/\\\(([\s\S]+?)\\\)/g, (a, s) => tex(s, false))
    .replace(/(^|[^\\$\w])\$([^\s$](?:[^$\n]{0,300}?[^\s$\\])?)\$(?![\w$])/g, (a, p, s) => p + tex(s, false));
}
function inline(t) {
  return esc(t)
    .replace(/\*\*([^*\n]+?)\*\*|__([^_\n]+?)__/g, (a, x, y) => `<b>${x || y}</b>`)
    .replace(/(^|[^*\w])\*(?!\s)([^*\n]+?)\*(?!\w)/g, '$1<i>$2</i>')
    .replace(/(^|[^_\w])_(?!\s)([^_\n]+?)_(?!\w)/g, '$1<i>$2</i>')
    .replace(/~~([^~\n]+)~~/g, '<s>$1</s>')
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,;:!?])/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
}
const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

function blocks(text) {
  const L = text.split('\n'); let h = '', para = [];
  const flush = () => { if (para.length) { h += `<p>${para.map(inline).join('<br>')}</p>`; para = []; } };
  const item = (l) => { let m = /^\s*[-*+•]\s+(.*)$/.exec(l); if (m) return { tag: 'ul', t: m[1] }; m = /^\s*(\d{1,3})[.)]\s+(.*)$/.exec(l); return m ? { tag: 'ol', n: +m[1], t: m[2] } : null; };
  for (let i = 0; i < L.length; i++) {
    const l = L[i];
    if (!l.trim()) { flush(); continue; }
    let m;
    if ((m = /^\s*\u0000(\d+)\u0000\s*$/.exec(l)) && DISPLAY.has(+m[1])) { flush(); h += l.trim(); continue; }
    if ((m = /^(#{1,6})\s+(.*)$/.exec(l))) { flush(); h += `<h4>${inline(m[2].replace(/\s*#+\s*$/, ''))}</h4>`; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { flush(); h += '<hr>'; continue; }
    if (/^\s*>/.test(l)) { flush(); const q = []; while (i < L.length && /^\s*>/.test(L[i])) q.push(L[i++].replace(/^\s*>\s?/, '')); i--; h += `<blockquote>${blocks(q.join('\n'))}</blockquote>`; continue; }
    if (l.includes('|') && i + 1 < L.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(L[i + 1])) {
      flush(); const head = cells(l); i += 2; const rows = []; while (i < L.length && L[i].includes('|') && L[i].trim()) rows.push(cells(L[i++])); i--;
      h += `<div class="tbl"><table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; continue;
    }
    const it = item(l);
    if (it) {
      flush(); const tag = it.tag, items = []; let start = it.n || 1;
      while (i < L.length) {
        const x = item(L[i]);
        if (x && x.tag === tag) { items.push(x.t); i++; continue; }
        if (L[i].trim() && /^\s{2,}\S/.test(L[i]) && items.length) { items[items.length - 1] += '\n' + L[i].trim(); i++; continue; } // suite indentée
        if (!L[i].trim()) { let j = i; while (j < L.length && !L[j].trim()) j++; const nx = j < L.length && item(L[j]); if (nx && nx.tag === tag) { i = j; continue; } } // liste aérée
        break;
      }
      i--; h += `<${tag}${tag === 'ol' && start !== 1 ? ` start="${start}"` : ''}>${items.map((t) => `<li>${t.split('\n').map(inline).join('<br>')}</li>`).join('')}</${tag}>`; continue;
    }
    para.push(l);
  }
  flush(); return h;
}

export function md(t) {
  const store = [], parts = String(t || '').replace(/\r/g, '').split(/^```[^\n]*\n?/m); let h = '';
  parts.forEach((p, i) => {
    if (i % 2) { h += `<pre><code>${esc(p.replace(/\n$/, ''))}</code></pre>`; return; }
    h += blocks(protect(p, store));
  });
  // formule seule dans un paragraphe : on enlève le paragraphe autour
  DISPLAY.clear();
  return h.replace(/\u0000(\d+)\u0000/g, (a, k) => store[+k]);
}

let katex = null, loading = null;
function loadKatex() {
  if (!loading) loading = (async () => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.crossOrigin = 'anonymous'; css.href = KATEX + 'katex.min.css'; document.head.append(css);
    katex = (await import(KATEX + 'katex.mjs')).default;
  })().catch(() => { loading = null; });
  return loading;
}
// Dessine les formules d'un élément (texte brut lisible tant que KaTeX n'est pas chargé ou si la formule est fausse).
export async function renderMath(root) {
  const list = root.querySelectorAll('.tex:not(.ok)'); if (!list.length) return;
  if (!katex) await loadKatex(); if (!katex) return;
  for (const el of root.querySelectorAll('.tex:not(.ok)')) {
    const src = el.textContent;
    try { katex.render(src, el, { displayMode: el.classList.contains('d'), throwOnError: false, strict: false, output: 'html' }); el.classList.add('ok'); el.title = src; }
    catch (e) { el.textContent = src; el.classList.add('ok'); }
  }
}
