-- Blop — base de données (Supabase). Fichier unique, rejouable à l'identique (create if not exists / or replace).
-- Hébergé dans le projet Supabase « Critical » (tables préfixées blop_), totalement indépendant du jeu.
-- Admin : une clé secrète choisie la première fois (blop_claim) ; seule son empreinte sha256 est stockée.
-- Tables fermées (RLS sans politique) : tout passe par les fonctions ci-dessous.

create or replace function public.blop_hash(p text) returns text
language sql immutable as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;

create table if not exists public.blop_admin (id integer primary key default 1 check (id = 1), hash text not null, at timestamptz not null default now());
alter table public.blop_admin enable row level security;

create table if not exists public.blop_conf (id integer primary key default 1 check (id = 1), conf jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
alter table public.blop_conf enable row level security;
insert into public.blop_conf (id) values (1) on conflict (id) do nothing;

create table if not exists public.blop_lessons (
  id bigserial primary key, kind text not null check (kind in ('qa', 'fait', 'texte', 'correction')),
  q text not null default '', a text not null, tags text not null default '', emotion text not null default '', at timestamptz not null default now()
);
alter table public.blop_lessons enable row level security;

-- Questions auxquelles Blop n'a pas su répondre (anonymes) : la boîte « À lui apprendre » de l'admin.
create table if not exists public.blop_misses (k text primary key, q text not null, n integer not null default 1, at timestamptz not null default now());
alter table public.blop_misses enable row level security;

create or replace function public.blop_admin_check(p_key text) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if p_key is null or not exists (select 1 from blop_admin a where a.hash = blop_hash(p_key)) then raise exception 'forbidden'; end if;
end $$;
revoke all on function public.blop_admin_check(text) from public, anon, authenticated;

-- Première fois seulement : la clé choisie devient la clé admin (ensuite : refusé).
create or replace function public.blop_claim(p_key text) returns json
language plpgsql security definer set search_path = public as $$
begin
  if p_key is null or length(p_key) < 12 or length(p_key) > 128 then raise exception 'weak_key'; end if;
  if exists (select 1 from blop_admin) then
    if exists (select 1 from blop_admin a where a.hash = blop_hash(p_key)) then return json_build_object('ok', true); end if;
    raise exception 'forbidden';
  end if;
  insert into blop_admin (id, hash) values (1, blop_hash(p_key));
  return json_build_object('ok', true, 'created', true);
end $$;

create or replace function public.blop_status() returns json
language sql stable security definer set search_path = public as $$ select json_build_object('claimed', exists (select 1 from blop_admin)) $$;

create or replace function public.blop_get() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('conf', c.conf, 'at', c.updated_at,
    'lessons', coalesce((select json_agg(json_build_object('id', l.id, 'kind', l.kind, 'q', l.q, 'a', l.a, 'tags', l.tags, 'emotion', l.emotion, 'at', l.at) order by l.id) from blop_lessons l), '[]'::json))
  from blop_conf c where c.id = 1;
$$;

create or replace function public.blop_set_conf(p_key text, p_conf jsonb) returns json
language plpgsql security definer set search_path = public as $$
begin
  perform blop_admin_check(p_key);
  if p_conf is null or jsonb_typeof(p_conf) <> 'object' then raise exception 'invalid_value'; end if;
  if length(p_conf::text) > 100000 then raise exception 'too_big'; end if;
  update blop_conf set conf = p_conf, updated_at = now() where id = 1;
  return json_build_object('at', now());
end $$;

-- Ajoute (p_id null) ou modifie une leçon. Caractères de contrôle retirés (retours à la ligne gardés).
create or replace function public.blop_teach(p_key text, p_id bigint, p_kind text, p_q text, p_a text, p_tags text default '', p_emotion text default '') returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_q text; v_a text; v_max integer;
begin
  perform blop_admin_check(p_key);
  if p_kind is null or p_kind not in ('qa', 'fait', 'texte', 'correction') then raise exception 'invalid_kind'; end if;
  v_q := btrim(regexp_replace(coalesce(p_q, ''), E'[\\x00-\\x09\\x0b-\\x1f\\x7f]', '', 'g'));
  v_a := btrim(regexp_replace(coalesce(p_a, ''), E'[\\x00-\\x09\\x0b-\\x1f\\x7f]', '', 'g'));
  v_max := case when p_kind = 'texte' then 30000 else 4000 end;
  if v_a = '' or length(v_a) > v_max or length(v_q) > 2000 then raise exception 'invalid_text'; end if;
  if p_kind in ('qa', 'correction') and v_q = '' then raise exception 'invalid_text'; end if;
  if p_id is null then
    if (select count(*) from blop_lessons) >= 5000 then raise exception 'too_many'; end if;
    insert into blop_lessons (kind, q, a, tags, emotion) values (p_kind, v_q, v_a, left(coalesce(p_tags, ''), 200), left(coalesce(p_emotion, ''), 40)) returning id into v_id;
  else
    update blop_lessons set kind = p_kind, q = v_q, a = v_a, tags = left(coalesce(p_tags, ''), 200), emotion = left(coalesce(p_emotion, ''), 40), at = now() where id = p_id returning id into v_id;
    if v_id is null then raise exception 'not_found'; end if;
  end if;
  return v_id;
end $$;

create or replace function public.blop_forget(p_key text, p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin perform blop_admin_check(p_key); delete from blop_lessons where id = p_id; end $$;

-- Un visiteur pose une question inconnue : comptée (sans rien sur la personne). 1 000 questions gardées au plus.
create or replace function public.blop_miss(p_q text) returns void
language plpgsql security definer set search_path = public as $$
declare v_q text := left(btrim(regexp_replace(coalesce(p_q, ''), '[[:cntrl:]]', ' ', 'g')), 300); v_k text;
begin
  v_k := left(regexp_replace(lower(v_q), '[^[:alnum:]]+', ' ', 'g'), 300); v_k := btrim(v_k);
  if length(v_k) < 2 then return; end if;
  insert into blop_misses (k, q) values (v_k, v_q) on conflict (k) do update set n = blop_misses.n + 1, at = now();
  delete from blop_misses where k in (select m.k from blop_misses m order by m.at desc offset 1000);
end $$;

create or replace function public.blop_misses_list(p_key text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform blop_admin_check(p_key);
  return coalesce((select json_agg(json_build_object('k', m.k, 'q', m.q, 'n', m.n, 'at', m.at) order by m.n desc, m.at desc) from (select * from blop_misses order by n desc, at desc limit 200) m), '[]'::json);
end $$;

create or replace function public.blop_miss_done(p_key text, p_k text) returns void
language plpgsql security definer set search_path = public as $$
begin perform blop_admin_check(p_key); delete from blop_misses where k = p_k; end $$;

revoke all on function public.blop_claim(text), public.blop_status(), public.blop_get(), public.blop_set_conf(text, jsonb), public.blop_teach(text, bigint, text, text, text, text, text),
  public.blop_forget(text, bigint), public.blop_miss(text), public.blop_misses_list(text), public.blop_miss_done(text, text) from public, anon, authenticated;
grant execute on function public.blop_claim(text), public.blop_status(), public.blop_get(), public.blop_set_conf(text, jsonb), public.blop_teach(text, bigint, text, text, text, text, text),
  public.blop_forget(text, bigint), public.blop_miss(text), public.blop_misses_list(text), public.blop_miss_done(text, text) to anon, authenticated;

-- Sujets à étudier : titres d'articles Wikipédia que Blop a consultés pour répondre (aucune donnée sur la personne).
-- Le robot GitHub (tools/learn.mjs) les lit chaque heure et les apprend dans model/savoir.json.
create table if not exists blop_topics (t text primary key, n int not null default 1, at timestamptz not null default now());
alter table blop_topics enable row level security;
revoke all on blop_topics from public, anon, authenticated;

create or replace function public.blop_seen(p_t text) returns void
language plpgsql security definer set search_path = public as $$
declare v_t text := left(btrim(regexp_replace(coalesce(p_t, ''), '[[:cntrl:]]', ' ', 'g')), 120);
begin
  if length(v_t) < 2 then return; end if;
  insert into blop_topics (t) values (v_t) on conflict (t) do update set n = blop_topics.n + 1, at = now();
  delete from blop_topics where t in (select x.t from blop_topics x order by x.at desc offset 2000);
end $$;

create or replace function public.blop_topics_list() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('t', x.t, 'n', x.n, 'at', x.at) order by x.n desc, x.at desc), '[]'::json) from (select * from blop_topics order by n desc, at desc limit 500) x;
$$;

revoke all on function public.blop_seen(text), public.blop_topics_list() from public, anon, authenticated;
grant execute on function public.blop_seen(text), public.blop_topics_list() to anon, authenticated;

-- IA en ligne (fonction Edge blop-chat → Groq) : limite de messages par visiteur et par heure.
-- Le visiteur n'est connu que par une empreinte de son adresse IP (jamais l'adresse elle-même), effacée après 2 h.
create table if not exists blop_rate (k text not null, h timestamptz not null, n int not null default 0, primary key (k, h));
alter table blop_rate enable row level security;
revoke all on blop_rate from public, anon, authenticated;

-- Appelée uniquement par la fonction Edge (rôle service) : l'admin passe toujours, les autres ont « limite » messages par heure.
create or replace function public.blop_chat_allow(p_ip text, p_key text default null) returns json
language plpgsql security definer set search_path = public as $$
declare v_lim int; v_k text := blop_hash('ip:' || coalesce(p_ip, '?')); v_h timestamptz := date_trunc('hour', now()); v_n int;
begin
  if p_key is not null and exists (select 1 from blop_admin a where a.hash = blop_hash(p_key)) then return json_build_object('ok', true, 'admin', true); end if;
  select coalesce((c.conf->'ia'->>'limite')::int, 30) into v_lim from blop_conf c where c.id = 1; v_lim := coalesce(v_lim, 30);
  if coalesce((select (c.conf->'ia'->>'serveur')::boolean from blop_conf c where c.id = 1), true) = false then return json_build_object('ok', false, 'why', 'off'); end if;
  delete from blop_rate where h < now() - interval '2 hours';
  insert into blop_rate (k, h, n) values (v_k, v_h, 1) on conflict (k, h) do update set n = blop_rate.n + 1 returning n into v_n;
  return json_build_object('ok', v_n <= v_lim, 'left', greatest(0, v_lim - v_n), 'why', case when v_n > v_lim then 'limite' end);
end $$;
revoke all on function public.blop_chat_allow(text, text) from public, anon, authenticated;

-- Secrets lus seulement par les fonctions Edge (rôle service). La valeur n'est JAMAIS écrite ici (dépôt public) :
-- insert into blop_secret (k, v) values ('GROQ_API_KEY', '…') on conflict (k) do update set v = excluded.v;
create table if not exists blop_secret (k text primary key, v text not null);
alter table blop_secret enable row level security;
revoke all on blop_secret from public, anon, authenticated;
create or replace function public.blop_secret_get(p_k text) returns text
language sql stable security definer set search_path = public as $$ select v from blop_secret where k = p_k $$;
revoke all on function public.blop_secret_get(text) from public, anon, authenticated;
