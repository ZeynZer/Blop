// Blop — IA en ligne : relais vers Groq (offre gratuite). La clé Groq reste côté serveur : secret GROQ_API_KEY, ou table fermée blop_secret.
// Reçoit { messages, max, temperature, key? } et renvoie le texte au fil de l'eau (text/plain). 429 : limite du visiteur ; 503 : quota Groq épuisé ou pas de clé.
// Modèles essayés dans l'ordre (secret GROQ_MODELS facultatif, séparés par des virgules) : si l'un est épuisé, on passe au suivant.
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Cross-Origin-Resource-Policy': 'cross-origin' };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const MODELS = (Deno.env.get('GROQ_MODELS') || 'openai/gpt-oss-120b,openai/gpt-oss-20b').split(',').map((s) => s.trim()).filter(Boolean);

const SB = Deno.env.get('SUPABASE_URL'), SRV = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const rpc = (fn: string, args: unknown) => fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: SRV!, Authorization: 'Bearer ' + SRV, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
// Clé Groq : secret Supabase GROQ_API_KEY, sinon table fermée blop_secret (lisible seulement par le serveur).
let groqKey = Deno.env.get('GROQ_API_KEY') || '', groqAt = 0;
async function groq() {
  if (Deno.env.get('GROQ_API_KEY') || (groqKey && Date.now() - groqAt < 300e3) || !SB || !SRV) return groqKey;
  try { const r = await rpc('blop_secret_get', { p_k: 'GROQ_API_KEY' }); if (r.ok) { groqKey = (await r.json()) || ''; groqAt = Date.now(); } } catch { /* garde l'ancienne */ }
  return groqKey;
}
async function allow(ip: string, key: string | null) {
  const url = SB, srv = SRV;
  if (!url || !srv) return { ok: true };
  try {
    const r = await fetch(`${url}/rest/v1/rpc/blop_chat_allow`, { method: 'POST', headers: { apikey: srv, Authorization: 'Bearer ' + srv, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_ip: ip, p_key: key }) });
    return r.ok ? await r.json() : { ok: true };
  } catch { return { ok: true }; }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const gk = await groq(); if (!gk) return json({ error: 'pas_de_cle' }, 503);
  let body: any; try { body = await req.json(); } catch { return json({ error: 'json' }, 400); }
  // garde-fous : taille des messages, nombre, longueur de réponse
  const msgs = (Array.isArray(body.messages) ? body.messages : []).slice(-20).filter((m: any) => m && ['system', 'user', 'assistant'].includes(m.role) && typeof m.content === 'string').map((m: any) => ({ role: m.role, content: m.content.slice(0, m.role === 'system' ? 12000 : 4000) }));
  if (!msgs.length || msgs.at(-1).role !== 'user') return json({ error: 'messages' }, 400);
  const max = Math.max(32, Math.min(1500, +body.max || 500)), temperature = Math.max(0, Math.min(1.2, +body.temperature || 0.4));
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('cf-connecting-ip') || '?';
  const a = await allow(ip, typeof body.key === 'string' ? body.key.slice(0, 128) : null);
  if (!a.ok) return json({ error: a.why || 'limite' }, a.why === 'off' ? 503 : 429);

  let last = 0;
  for (const model of MODELS) {
    const reasoning = /gpt-oss/.test(model) ? { reasoning_effort: 'low', include_reasoning: false } : {};
    let r: Response | null = null;
    for (const extra of [reasoning, {}]) {
      r = await fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { Authorization: 'Bearer ' + gk, 'Content-Type': 'application/json' }, body: JSON.stringify({ model, messages: msgs, max_completion_tokens: max + (/gpt-oss/.test(model) ? 400 : 0), temperature, stream: true, ...extra }) });
      if (r.status !== 400 || !Object.keys(extra).length) break; // paramètre refusé : on réessaie sans
    }
    if (!r || !r.ok || !r.body) { last = r ? r.status : 0; continue; } // quota épuisé, modèle indisponible… modèle suivant
    // flux Groq (SSE) → texte brut
    const dec = new TextDecoder(), enc = new TextEncoder(), reader = r.body.getReader(); let buf = '';
    const out = new ReadableStream({
      // on lit jusqu'à avoir du texte à donner (un morceau sans texte ne doit pas laisser le flux en attente)
      async pull(c) {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) { c.close(); return; }
          buf += dec.decode(value, { stream: true }); const lines = buf.split('\n'); buf = lines.pop() || ''; let sent = false;
          for (const l of lines) {
            if (!l.startsWith('data:')) continue; const d = l.slice(5).trim();
            if (d === '[DONE]') { c.close(); reader.cancel().catch(() => {}); return; }
            try { const t = JSON.parse(d).choices?.[0]?.delta?.content; if (t) { c.enqueue(enc.encode(t)); sent = true; } } catch { /* ligne incomplète */ }
          }
          if (sent) return;
        }
      },
      cancel() { reader.cancel(); },
    });
    return new Response(out, { headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8', 'X-Blop-Model': model, 'Access-Control-Expose-Headers': 'X-Blop-Model', 'Cache-Control': 'no-store' } });
  }
  return json({ error: last === 401 ? 'cle_refusee' : 'quota', status: last }, 503);
});
