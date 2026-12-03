-- Editor de fluxo mais completo (números por fluxo, plano e etapa; cache de mídias; apagar mensagens depois de um tempo)
-- + segurança (limite de acessos por minuto nas páginas públicas; tipos e tamanhos de arquivo nas pastas de mídia).

-- ─── Números do fluxo: leads, VIPs, receita, /start, PIX por etapa e vendas por plano ─────────────────
create or replace function public.tg_flow_stats(_ws uuid, _since timestamptz default '-infinity') returns jsonb
language sql stable security definer set search_path = public as $$
  with f as (select id from public.bot_flows where workspace_id = _ws),
  fb as (select b.id as bot_id, b.default_flow_id as flow_id from public.bots b where b.workspace_id = _ws and b.default_flow_id is not null),
  pay as (
    select o.flow_id, p.* from public.payments p join public.offers o on o.id = p.offer_id
    where p.workspace_id = _ws and o.flow_id is not null and p.created_at >= _since)
  select case when public.member_level(_ws, 'telegram') < 1 then '{}'::jsonb else coalesce((
    select jsonb_object_agg(f.id, jsonb_build_object(
      'leads', (select count(*) from public.bot_leads l join fb on fb.bot_id = l.bot_id where fb.flow_id = f.id and l.first_seen_at >= _since),
      'vips', (select count(distinct s.lead_id) from public.subscriptions s join public.offers o on o.id = s.offer_id where o.flow_id = f.id and s.status = 'ativa'),
      'receita_total', (select coalesce(sum(p.amount), 0) from public.payments p join public.offers o on o.id = p.offer_id where o.flow_id = f.id and p.status = 'pago'),
      'starts', (select count(*) from public.bot_events e join fb on fb.bot_id = e.bot_id where fb.flow_id = f.id and e.type = 'start' and e.at >= _since),
      'gerados', (select count(*) from pay where pay.flow_id = f.id),
      'pagos', (select count(*) from pay where pay.flow_id = f.id and pay.status = 'pago'),
      'receita', (select coalesce(sum(amount), 0) from pay where pay.flow_id = f.id and pay.status = 'pago'),
      'por_etapa', coalesce((select jsonb_object_agg(k, v) from (
          select coalesce(kind, 'inicial') k, jsonb_build_object('gerados', count(*), 'pagos', count(*) filter (where status = 'pago'),
                 'receita', coalesce(sum(amount) filter (where status = 'pago'), 0)) v
          from pay where pay.flow_id = f.id group by 1) x), '{}'::jsonb),
      'por_plano', coalesce((select jsonb_object_agg(offer_id, v) from (
          select offer_id, jsonb_build_object('vendas', count(*), 'receita', coalesce(sum(amount), 0)) v
          from pay where pay.flow_id = f.id and pay.status = 'pago' group by 1) x), '{}'::jsonb),
      'bump', jsonb_build_object(
          'pedidos', (select count(*) from pay where pay.flow_id = f.id and coalesce(kind, 'inicial') = 'inicial'),
          'aceitos', (select count(*) from pay where pay.flow_id = f.id and cardinality(coalesce(extra_offer_ids, '{}')) > 0),
          'pagos', (select count(*) from pay where pay.flow_id = f.id and status = 'pago' and cardinality(coalesce(extra_offer_ids, '{}')) > 0))
    )) from f), '{}'::jsonb) end $$;
revoke execute on function public.tg_flow_stats(uuid, timestamptz) from public, anon;
grant execute on function public.tg_flow_stats(uuid, timestamptz) to authenticated;

-- ─── Cache de mídias: o Telegram devolve um "file_id" na 1ª vez; depois o robô reenvia na hora, sem baixar de novo ─
-- bot_key = número do robô no Telegram (o file_id só vale para o mesmo robô).
create table if not exists public.tg_media_cache (
  bot_key    text not null,
  url        text not null,
  file_id    text not null,
  created_at timestamptz not null default now(),
  primary key (bot_key, url)
);
alter table public.tg_media_cache enable row level security;   -- só o servidor (service_role) usa

-- ─── Mensagens para apagar depois de um tempo (boas-vindas, ofertas) ───────────────────────────────
create table if not exists public.tg_scheduled_deletes (
  id          bigint generated always as identity primary key,
  bot_id      uuid not null references public.bots(id) on delete cascade,
  chat_id     bigint not null,
  message_ids bigint[] not null,
  due_at      timestamptz not null,
  done        boolean not null default false
);
create index if not exists tg_scheduled_deletes_due_idx on public.tg_scheduled_deletes (due_at) where not done;
alter table public.tg_scheduled_deletes enable row level security;   -- só o servidor usa

-- ─── Segurança: limite de acessos por minuto ────────────────────────────────────────────────────────
create table if not exists public.rate_limits (
  key          text primary key,
  window_start timestamptz not null default now(),
  hits         int not null default 0
);
alter table public.rate_limits enable row level security;   -- ninguém lê pela API

/** true = ainda dentro do limite (_max acessos a cada _secs segundos para essa chave). */
create or replace function public.rate_ok(_key text, _max int, _secs int) returns boolean
language plpgsql security definer set search_path = public as $$
declare h int;
begin
  insert into public.rate_limits as r (key, window_start, hits) values (left(_key, 200), now(), 1)
  on conflict (key) do update set
    hits = case when r.window_start < now() - make_interval(secs => _secs) then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => _secs) then now() else r.window_start end
  returning hits into h;
  if random() < 0.005 then delete from public.rate_limits where window_start < now() - interval '1 day'; end if;
  return h <= _max;
end $$;
revoke execute on function public.rate_ok(text, int, int) from public, anon, authenticated;
grant execute on function public.rate_ok(text, int, int) to service_role;

/** IP de quem chamou a API (para limitar acessos nas páginas públicas). */
create or replace function public.request_ip() returns text
language sql stable set search_path = public as $$
  select coalesce(nullif(trim(split_part(coalesce(
    (coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb) ->> 'x-forwarded-for',
    (coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb) ->> 'x-real-ip', ''), ',', 1)), ''), 'sem-ip') $$;

-- Páginas públicas com limite: link rastreado (30 cliques/min por IP) e bio link (60 visitas/min por IP).
create or replace function public.tg_track_click(_code text, _params jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l public.tracking_links; u text; cid uuid; h jsonb; keep jsonb := '{}'::jsonb; k text;
begin
  if not public.rate_ok('click:' || public.request_ip(), 30, 60) then return jsonb_build_object('ok', false, 'motivo', 'muitos acessos'); end if;
  select * into l from public.tracking_links where slug = _code;
  if not found then return jsonb_build_object('ok', false); end if;
  select username into u from public.bots where id = l.bot_id;
  if u is null then return jsonb_build_object('ok', false); end if;
  foreach k in array array['fbclid','ttclid','gclid','fbp','fbc','ttp','utm_source','utm_medium','utm_campaign','utm_content','utm_term','src','sck','page'] loop
    if coalesce(_params ->> k, '') <> '' then keep := keep || jsonb_build_object(k, left(_params ->> k, 300)); end if;
  end loop;
  h := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  insert into public.tracking_clicks (workspace_id, link_id, params, ip, user_agent)
  values (l.workspace_id, l.id, l.utm || keep, left(public.request_ip(), 64), left(h ->> 'user-agent', 400))
  returning id into cid;
  update public.tracking_links set clicks = clicks + 1 where id = l.id;
  return jsonb_build_object('ok', true, 'url', 'https://t.me/' || u || '?start=c' || replace(cid::text, '-', ''));
end $$;

create or replace function public.bio_page(_slug text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b public.bio_pages;
begin
  if not public.rate_ok('bio:' || public.request_ip(), 60, 60) then return null; end if;
  update public.bio_pages set views = views + 1 where slug = lower(_slug) and active returning * into b;
  if not found then return null; end if;
  return jsonb_build_object('title', b.title, 'bio', b.bio, 'avatar_url', b.avatar_url, 'theme', b.theme,
    'links', coalesce((select jsonb_agg(jsonb_build_object('i', i - 1, 'label', x ->> 'label', 'url', x ->> 'url') order by i)
                       from jsonb_array_elements(b.links) with ordinality as t(x, i) where coalesce(x ->> 'url', '') ~ '^https?://'), '[]'::jsonb));
end $$;

create or replace function public.bio_click(_slug text, _index int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.rate_ok('bioclick:' || public.request_ip(), 60, 60) then return; end if;
  update public.bio_pages
  set links = jsonb_set(links, array[_index::text, 'clicks'], to_jsonb(coalesce((links -> _index ->> 'clicks')::int, 0) + 1))
  where slug = lower(_slug) and active and _index >= 0 and _index < jsonb_array_length(links);
end $$;

-- ─── Segurança: tipos e tamanhos de arquivo nas pastas de mídia ────────────────────────────────────
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    update storage.buckets set file_size_limit = 52428800,
      allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/quicktime','video/webm','audio/mpeg','audio/ogg','audio/mp4','audio/wav','audio/x-m4a']
    where id = 'telegram-media';
    update storage.buckets set file_size_limit = coalesce(file_size_limit, 20971520),
      allowed_mime_types = coalesce(allowed_mime_types, array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','application/pdf'])
    where id = 'site-portfolio';
  end if;
end $$;
