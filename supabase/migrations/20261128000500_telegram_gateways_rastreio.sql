-- Telegram: gateways com troca automática (NXGate + SyncPay), rastreamento (Meta, TikTok, UTMify e links rastreados),
-- webhooks de saída (avisam outro sistema quando algo acontece) e bio link (página pública com seus links).

-- ─── Gateways: registro da última falha (para a troca automática e a tela) ─────────────────────────
alter table public.gateways add column if not exists last_error_at timestamptz;
alter table public.gateways add column if not exists fail_count int not null default 0;

-- ─── Rastreamento ────────────────────────────────────────────────────────────────────────────────
create table if not exists public.tracking_profiles (
  id                     uuid primary key default gen_random_uuid(),
  workspace_id           uuid not null references public.workspaces(id) on delete cascade,
  name                   text not null,
  meta_pixel_id          text,
  meta_token_secret_id   uuid,     -- token da API de Conversões (cofre)
  meta_test_code         text,     -- código de teste do Gerenciador de Eventos (opcional)
  tiktok_pixel_id        text,
  tiktok_token_secret_id uuid,     -- token da Events API (cofre)
  utmify_token_secret_id uuid,     -- token de API da UTMify (cofre)
  events                 jsonb not null default '{"start": true, "pix": true, "paid": true}'::jsonb,
  active                 boolean not null default true,
  created_at             timestamptz not null default now()
);
alter table public.bot_flows add column if not exists tracking_profile_id uuid references public.tracking_profiles(id) on delete set null;

-- tracking_links já existe desde o início (slug = código do link). Ganha nome e regra do código.
alter table public.tracking_links add column if not exists name text;
alter table public.tracking_links alter column start_param set default '';
alter table public.tracking_links drop constraint if exists tracking_links_slug_chk;
alter table public.tracking_links add constraint tracking_links_slug_chk check (slug ~ '^[A-Za-z0-9_-]{3,40}$') not valid;
create index if not exists tracking_links_ws_idx on public.tracking_links (workspace_id, created_at desc);

create table if not exists public.tracking_clicks (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  link_id      uuid not null references public.tracking_links(id) on delete cascade,
  params       jsonb not null default '{}'::jsonb,   -- fbclid, ttclid, fbp, utm_*...
  ip           text,
  user_agent   text,
  created_at   timestamptz not null default now()
);
create index if not exists tracking_clicks_link_idx on public.tracking_clicks (link_id, created_at desc);

alter table public.bot_leads add column if not exists link_id uuid references public.tracking_links(id) on delete set null;
alter table public.bot_leads add column if not exists click_id uuid references public.tracking_clicks(id) on delete set null;

create table if not exists public.tracking_events (
  id           bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  profile_id   uuid references public.tracking_profiles(id) on delete cascade,
  platform     text not null check (platform in ('meta','tiktok','utmify')),
  event        text not null,
  event_key    text not null,       -- evita mandar o mesmo evento duas vezes
  lead_id      uuid references public.bot_leads(id) on delete set null,
  payment_id   uuid references public.payments(id) on delete set null,
  status       text not null default 'enviando' check (status in ('enviando','ok','erro')),
  response     text,
  created_at   timestamptz not null default now(),
  unique (platform, event_key)
);
create index if not exists tracking_events_ws_idx on public.tracking_events (workspace_id, created_at desc);

-- ─── Webhooks de saída ───────────────────────────────────────────────────────────────────────────
create table if not exists public.outgoing_webhooks (
  id             uuid primary key default gen_random_uuid(),
  workspace_id   uuid not null references public.workspaces(id) on delete cascade,
  name           text not null,
  url            text not null check (url ~ '^https://'),
  events         text[] not null default array['pagamento.aprovado'],
  signing_secret text not null default encode(gen_random_bytes(24), 'hex'),
  active         boolean not null default true,
  fail_count     int not null default 0,     -- falhas seguidas; 5 → desliga sozinho
  last_status    int,
  last_at        timestamptz,
  created_at     timestamptz not null default now()
);

create table if not exists public.webhook_deliveries (
  id            bigint generated always as identity primary key,
  workspace_id  uuid not null references public.workspaces(id) on delete cascade,
  webhook_id    uuid not null references public.outgoing_webhooks(id) on delete cascade,
  event         text not null,
  payload       jsonb not null,
  status        text not null default 'pendente' check (status in ('pendente','enviando','ok','falhou')),
  attempts      int not null default 0,
  next_at       timestamptz not null default now(),
  response_code int,
  response_body text,
  created_at    timestamptz not null default now()
);
create index if not exists webhook_deliveries_due_idx on public.webhook_deliveries (next_at) where status = 'pendente';
create index if not exists webhook_deliveries_hook_idx on public.webhook_deliveries (webhook_id, created_at desc);

-- ─── Bio link ────────────────────────────────────────────────────────────────────────────────────
create table if not exists public.bio_pages (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  slug         text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  title        text not null,
  bio          text,
  avatar_url   text,
  theme        jsonb not null default '{"bg": "#0f172a", "accent": "#7c3aed", "text": "#ffffff"}'::jsonb,
  links        jsonb not null default '[]'::jsonb,   -- [{label, url, clicks}]
  active       boolean not null default true,
  views        int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ─── Permissões (quem vê/edita o Telegram no espaço) ─────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['tracking_profiles','outgoing_webhooks','bio_pages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_write', t);
    execute format('create policy %I on public.%I for select using (public.member_level(workspace_id, ''telegram'') >= 1)', t || '_read', t);
    execute format('create policy %I on public.%I for all using (public.member_level(workspace_id, ''telegram'') >= 2) with check (public.member_level(workspace_id, ''telegram'') >= 2)', t || '_write', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
  foreach t in array array['tracking_clicks','tracking_events','webhook_deliveries'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select using (public.member_level(workspace_id, ''telegram'') >= 1)', t || '_read', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
-- O segredo de assinatura do webhook só aparece para quem administra (a tela mostra para copiar).
revoke select on public.outgoing_webhooks from authenticated;
grant select (id, workspace_id, name, url, events, active, fail_count, last_status, last_at, created_at) on public.outgoing_webhooks to authenticated;

create or replace function public.tg_webhook_secret(_id uuid) returns text
language sql stable security definer set search_path = public as $$
  select signing_secret from public.outgoing_webhooks w where w.id = _id and public.is_manager(w.workspace_id) $$;
revoke execute on function public.tg_webhook_secret(uuid) from public, anon;
grant execute on function public.tg_webhook_secret(uuid) to authenticated;

-- ─── Cofre: chaves de rastreamento também ficam lá ───────────────────────────────────────────────
create or replace function public.tg_store_secret(_kind text, _id uuid, _value text) returns void
language plpgsql security definer set search_path = public, vault as $$
declare ws uuid; cur uuid; v text := nullif(trim(coalesce(_value, '')), ''); new_id uuid;
begin
  if v is null then raise exception 'Informe o valor.'; end if;
  if _kind = 'bot_token' then
    select workspace_id, token_secret_id into ws, cur from public.bots where id = _id;
  elsif _kind = 'gateway_key' then
    select workspace_id, secret_id into ws, cur from public.gateways where id = _id;
  elsif _kind = 'gateway_webhook' then
    select workspace_id, webhook_secret_id into ws, cur from public.gateways where id = _id;
  elsif _kind = 'meta_token' then
    select workspace_id, meta_token_secret_id into ws, cur from public.tracking_profiles where id = _id;
  elsif _kind = 'tiktok_token' then
    select workspace_id, tiktok_token_secret_id into ws, cur from public.tracking_profiles where id = _id;
  elsif _kind = 'utmify_token' then
    select workspace_id, utmify_token_secret_id into ws, cur from public.tracking_profiles where id = _id;
  else raise exception 'Tipo inválido.'; end if;
  if ws is null then raise exception 'Cadastro não encontrado.'; end if;
  if not public.is_manager(ws) then raise exception 'Só quem administra o espaço pode salvar chaves.'; end if;
  if cur is not null then
    perform vault.update_secret(cur, v);
  else
    new_id := vault.create_secret(v, _kind || ':' || _id::text, 'Superflow · Telegram');
    if _kind = 'bot_token' then update public.bots set token_secret_id = new_id where id = _id;
    elsif _kind = 'gateway_key' then update public.gateways set secret_id = new_id where id = _id;
    elsif _kind = 'gateway_webhook' then update public.gateways set webhook_secret_id = new_id where id = _id;
    elsif _kind = 'meta_token' then update public.tracking_profiles set meta_token_secret_id = new_id where id = _id;
    elsif _kind = 'tiktok_token' then update public.tracking_profiles set tiktok_token_secret_id = new_id where id = _id;
    else update public.tracking_profiles set utmify_token_secret_id = new_id where id = _id; end if;
  end if;
end $$;
revoke execute on function public.tg_store_secret(text, uuid, text) from public, anon;
grant execute on function public.tg_store_secret(text, uuid, text) to authenticated;

create or replace function public.tg_secret_status(_ws uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.member_level(_ws, 'telegram') < 1 then '{}'::jsonb else jsonb_build_object(
    'bots', coalesce((select jsonb_object_agg(id, jsonb_build_object('token', token_secret_id is not null, 'webhook', webhook_set_at)) from public.bots where workspace_id = _ws), '{}'::jsonb),
    'gateways', coalesce((select jsonb_object_agg(id, jsonb_build_object('key', secret_id is not null, 'hmac', webhook_secret_id is not null)) from public.gateways where workspace_id = _ws), '{}'::jsonb),
    'tracking', coalesce((select jsonb_object_agg(id, jsonb_build_object('meta', meta_token_secret_id is not null, 'tiktok', tiktok_token_secret_id is not null, 'utmify', utmify_token_secret_id is not null)) from public.tracking_profiles where workspace_id = _ws), '{}'::jsonb)
  ) end $$;

-- ─── Página pública do link rastreado (/r/<código>) ──────────────────────────────────────────────
/** O que a página precisa para carregar os pixels antes de mandar a pessoa para o Telegram. Sem dados privados. */
create or replace function public.tg_link_info(_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('ok', true, 'meta', tp.meta_pixel_id, 'tiktok', tp.tiktok_pixel_id)
  from public.tracking_links l
  join public.bots b on b.id = l.bot_id
  left join public.bot_flows f on f.id = b.default_flow_id
  left join public.tracking_profiles tp on tp.id = f.tracking_profile_id and tp.active
  where l.slug = _code and b.username is not null $$;
revoke execute on function public.tg_link_info(text) from public;
grant execute on function public.tg_link_info(text) to anon, authenticated;

/** Registra o clique (origem, fbclid, IP, navegador) e devolve o endereço do robô com o código do clique. */
create or replace function public.tg_track_click(_code text, _params jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l public.tracking_links; u text; cid uuid; h jsonb; keep jsonb := '{}'::jsonb; k text;
begin
  select * into l from public.tracking_links where slug = _code;
  if not found then return jsonb_build_object('ok', false); end if;
  select username into u from public.bots where id = l.bot_id;
  if u is null then return jsonb_build_object('ok', false); end if;
  -- Só guarda as chaves conhecidas, cada uma com até 300 caracteres.
  foreach k in array array['fbclid','ttclid','gclid','fbp','fbc','ttp','utm_source','utm_medium','utm_campaign','utm_content','utm_term','src','sck','page'] loop
    if coalesce(_params ->> k, '') <> '' then keep := keep || jsonb_build_object(k, left(_params ->> k, 300)); end if;
  end loop;
  h := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  insert into public.tracking_clicks (workspace_id, link_id, params, ip, user_agent)
  values (l.workspace_id, l.id, l.utm || keep, left(trim(split_part(coalesce(h ->> 'x-forwarded-for', h ->> 'x-real-ip', ''), ',', 1)), 64), left(h ->> 'user-agent', 400))
  returning id into cid;
  update public.tracking_links set clicks = clicks + 1 where id = l.id;
  return jsonb_build_object('ok', true, 'url', 'https://t.me/' || u || '?start=c' || replace(cid::text, '-', ''));
end $$;
revoke execute on function public.tg_track_click(text, jsonb) from public;
grant execute on function public.tg_track_click(text, jsonb) to anon, authenticated;

/** Números de cada link: cliques, leads, vendas e receita. */
create or replace function public.tg_link_stats(_ws uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.member_level(_ws, 'telegram') < 1 then '{}'::jsonb else coalesce((
    select jsonb_object_agg(l.id, jsonb_build_object(
      'cliques', l.clicks,
      'leads', (select count(*) from public.bot_leads bl where bl.link_id = l.id),
      'vendas', (select count(*) from public.payments p join public.bot_leads bl on bl.id = p.lead_id where bl.link_id = l.id and p.status = 'pago'),
      'receita', (select coalesce(sum(p.amount), 0) from public.payments p join public.bot_leads bl on bl.id = p.lead_id where bl.link_id = l.id and p.status = 'pago')))
    from public.tracking_links l where l.workspace_id = _ws), '{}'::jsonb) end $$;
revoke execute on function public.tg_link_stats(uuid) from public, anon;
grant execute on function public.tg_link_stats(uuid) to authenticated;

-- ─── Webhooks de saída: o banco coloca na fila; o agendador envia ────────────────────────────────
create or replace function public.tg_emit_webhook(_ws uuid, _event text, _data jsonb) returns void
language sql security definer set search_path = public as $$
  insert into public.webhook_deliveries (workspace_id, webhook_id, event, payload)
  select w.workspace_id, w.id, _event, jsonb_build_object('event', _event, 'created_at', now(), 'data', _data)
  from public.outgoing_webhooks w where w.workspace_id = _ws and w.active and _event = any(w.events) $$;
revoke execute on function public.tg_emit_webhook(uuid, text, jsonb) from public, anon, authenticated;

create or replace function public.tg_payment_payload(p public.payments) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'payment_id', p.id, 'status', p.status, 'amount', p.amount, 'kind', p.kind, 'paid_at', p.paid_at, 'created_at', p.created_at,
    'offer', (select jsonb_build_object('id', o.id, 'name', o.name) from public.offers o where o.id = p.offer_id),
    'gateway', (select g.provider from public.gateways g where g.id = p.gateway_id),
    'lead', (select jsonb_build_object('id', l.id, 'telegram_id', l.telegram_user_id, 'first_name', l.first_name, 'last_name', l.last_name, 'username', l.username,
                    'origin', (select c.params from public.tracking_clicks c where c.id = l.click_id), 'start', l.start_param)
             from public.bot_leads l where l.id = p.lead_id)) $$;
revoke execute on function public.tg_payment_payload(public.payments) from public, anon, authenticated;

create or replace function public.tg_hook_payments() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.tg_emit_webhook(new.workspace_id, 'pix.gerado', public.tg_payment_payload(new));
  elsif new.status = 'pago' and old.status is distinct from 'pago' then
    perform public.tg_emit_webhook(new.workspace_id, 'pagamento.aprovado', public.tg_payment_payload(new));
  elsif new.status = 'expirado' and old.status = 'gerado' then
    perform public.tg_emit_webhook(new.workspace_id, 'pix.expirado', public.tg_payment_payload(new));
  end if;
  return null;
end $$;
drop trigger if exists payments_webhooks on public.payments;
create trigger payments_webhooks after insert or update of status on public.payments for each row execute function public.tg_hook_payments();

create or replace function public.tg_hook_leads() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform public.tg_emit_webhook(new.workspace_id, 'lead.novo', jsonb_build_object('lead_id', new.id, 'bot_id', new.bot_id, 'telegram_id', new.telegram_user_id,
      'first_name', new.first_name, 'last_name', new.last_name, 'username', new.username, 'start', new.start_param));
  elsif new.is_blocked and not old.is_blocked then
    perform public.tg_emit_webhook(new.workspace_id, 'lead.bloqueou', jsonb_build_object('lead_id', new.id, 'telegram_id', new.telegram_user_id, 'username', new.username));
  end if;
  return null;
end $$;
drop trigger if exists bot_leads_webhooks on public.bot_leads;
create trigger bot_leads_webhooks after insert or update of is_blocked on public.bot_leads for each row execute function public.tg_hook_leads();

create or replace function public.tg_hook_subscriptions() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'ativa' and new.status in ('expirada', 'removido') then
    perform public.tg_emit_webhook(new.workspace_id, 'assinatura.expirada', jsonb_build_object('subscription_id', new.id, 'lead_id', new.lead_id,
      'offer', (select o.name from public.offers o where o.id = new.offer_id), 'group', (select g.title from public.vip_groups g where g.id = new.vip_group_id),
      'ends_at', new.ends_at, 'removed', new.status = 'removido'));
  end if;
  return null;
end $$;
drop trigger if exists subscriptions_webhooks on public.subscriptions;
create trigger subscriptions_webhooks after update of status on public.subscriptions for each row execute function public.tg_hook_subscriptions();

-- ─── Bio link: leitura pública e contagem ───────────────────────────────────────────────────────
create or replace function public.bio_page(_slug text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b public.bio_pages;
begin
  update public.bio_pages set views = views + 1 where slug = lower(_slug) and active returning * into b;
  if not found then return null; end if;
  return jsonb_build_object('title', b.title, 'bio', b.bio, 'avatar_url', b.avatar_url, 'theme', b.theme,
    'links', coalesce((select jsonb_agg(jsonb_build_object('i', i - 1, 'label', x ->> 'label', 'url', x ->> 'url') order by i)
                       from jsonb_array_elements(b.links) with ordinality as t(x, i) where coalesce(x ->> 'url', '') ~ '^https?://'), '[]'::jsonb));
end $$;
revoke execute on function public.bio_page(text) from public;
grant execute on function public.bio_page(text) to anon, authenticated;

create or replace function public.bio_click(_slug text, _index int) returns void
language sql security definer set search_path = public as $$
  update public.bio_pages
  set links = jsonb_set(links, array[_index::text, 'clicks'], to_jsonb(coalesce((links -> _index ->> 'clicks')::int, 0) + 1))
  where slug = lower(_slug) and active and _index >= 0 and _index < jsonb_array_length(links) $$;
revoke execute on function public.bio_click(text, int) from public;
grant execute on function public.bio_click(text, int) to anon, authenticated;

-- ─── Robô "só registro": guardado no Superflow sem tirar o robô de outro sistema (ex.: SharkBot) ──────
-- O Telegram só deixa um sistema receber as mensagens de cada robô. Por padrão o robô fica só como registro;
-- o Superflow só passa a responder quando a pessoa escolhe "Vender pelo Superflow".
alter table public.bots add column if not exists mode text not null default 'registro' check (mode in ('ativo', 'registro'));
update public.bots set mode = 'registro' where default_flow_id is null;
update public.bots set mode = 'ativo' where default_flow_id is not null;
