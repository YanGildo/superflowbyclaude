-- Vendas pelo Telegram (fases 1 e 2): bot conectado, ofertas que liberam vários grupos/canais,
-- PIX pela NXGate, registro de cada aviso de pagamento e liberação automática (uma vez só).
-- Token do bot e chaves dos gateways ficam no cofre (Vault); o navegador nunca lê.

alter table public.bots add column if not exists token_secret_id uuid;
alter table public.bots add column if not exists webhook_set_at timestamptz;
alter table public.bots add column if not exists welcome_text text;
alter table public.bots add column if not exists gateway_id uuid references public.gateways(id) on delete set null;

alter table public.gateways add column if not exists secret_id uuid;          -- api_key
alter table public.gateways add column if not exists webhook_secret_id uuid;  -- segredo HMAC do webhook (opcional)
alter table public.gateways add column if not exists sandbox boolean not null default false;

alter table public.offers add column if not exists bot_id uuid references public.bots(id) on delete set null;
alter table public.offers add column if not exists gateway_id uuid references public.gateways(id) on delete set null;
alter table public.offers add column if not exists position int not null default 0;

alter table public.vip_groups add column if not exists bot_is_admin boolean not null default false;
alter table public.vip_groups add column if not exists can_invite boolean not null default false;
alter table public.vip_groups add column if not exists can_ban boolean not null default false;
alter table public.vip_groups add column if not exists updated_at timestamptz not null default now();

alter table public.payments add column if not exists qr_sent boolean not null default false;

-- Um produto pode liberar vários grupos/canais.
create table if not exists public.offer_vip_groups (
  offer_id     uuid not null references public.offers(id) on delete cascade,
  vip_group_id uuid not null references public.vip_groups(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  primary key (offer_id, vip_group_id)
);

-- Cada aviso de pagamento recebido, como chegou (auditoria) e trava para não processar duas vezes.
create table if not exists public.payment_events (
  id           bigint generated always as identity primary key,
  workspace_id uuid references public.workspaces(id) on delete cascade,
  gateway_id   uuid references public.gateways(id) on delete set null,
  payment_id   uuid references public.payments(id) on delete set null,
  delivery_id  text,
  external_id  text,
  event        text,
  signature_ok boolean,
  status       text not null default 'recebido',
  payload      jsonb,
  created_at   timestamptz not null default now(),
  unique (gateway_id, delivery_id)
);

alter table public.offer_vip_groups enable row level security;
alter table public.payment_events enable row level security;
drop policy if exists offer_vip_groups_read on public.offer_vip_groups;
drop policy if exists offer_vip_groups_write on public.offer_vip_groups;
drop policy if exists payment_events_read on public.payment_events;
create policy offer_vip_groups_read on public.offer_vip_groups for select using (public.member_level(workspace_id, 'telegram') >= 1);
create policy offer_vip_groups_write on public.offer_vip_groups for all using (public.member_level(workspace_id, 'telegram') >= 2)
  with check (public.member_level(workspace_id, 'telegram') >= 2);
create policy payment_events_read on public.payment_events for select using (public.member_level(workspace_id, 'telegram') >= 1);
revoke all on public.offer_vip_groups, public.payment_events from anon;
grant select, insert, update, delete on public.offer_vip_groups to authenticated;
grant select on public.payment_events to authenticated;

-- O token sai da tabela bot_secrets e vai para o cofre; ela fica só com o segredo do webhook
-- (que o Telegram manda em cada aviso). Tabela sem política: só o servidor lê.
alter table public.bot_secrets alter column token drop not null;
update public.bot_secrets set token = null where token is not null;
revoke all on public.bot_secrets, public.gateway_secrets from anon, authenticated;

/** Guarda (ou troca) um segredo no cofre e liga ao bot/gateway. Só quem administra o espaço. */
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
  else raise exception 'Tipo inválido.'; end if;
  if ws is null then raise exception 'Cadastro não encontrado.'; end if;
  if not public.is_manager(ws) then raise exception 'Só quem administra o espaço pode salvar chaves.'; end if;
  if cur is not null then
    perform vault.update_secret(cur, v);
  else
    new_id := vault.create_secret(v, _kind || ':' || _id::text, 'Superflow · Telegram');
    if _kind = 'bot_token' then update public.bots set token_secret_id = new_id where id = _id;
    elsif _kind = 'gateway_key' then update public.gateways set secret_id = new_id where id = _id;
    else update public.gateways set webhook_secret_id = new_id where id = _id; end if;
  end if;
end $$;
revoke execute on function public.tg_store_secret(text, uuid, text) from public, anon;
grant execute on function public.tg_store_secret(text, uuid, text) to authenticated;

/** Lê um segredo do cofre. Só a função do servidor (service_role). */
create or replace function public.tg_read_secret(_secret uuid) returns text
language sql stable security definer set search_path = public, vault as $$
  select decrypted_secret from vault.decrypted_secrets where id = _secret $$;
revoke execute on function public.tg_read_secret(uuid) from public, anon, authenticated;
grant execute on function public.tg_read_secret(uuid) to service_role;

/** O que a tela precisa saber das chaves (salva ou não), sem mostrar nada delas. */
create or replace function public.tg_secret_status(_ws uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.member_level(_ws, 'telegram') < 1 then '{}'::jsonb else jsonb_build_object(
    'bots', coalesce((select jsonb_object_agg(id, jsonb_build_object('token', token_secret_id is not null, 'webhook', webhook_set_at)) from public.bots where workspace_id = _ws), '{}'::jsonb),
    'gateways', coalesce((select jsonb_object_agg(id, jsonb_build_object('key', secret_id is not null, 'hmac', webhook_secret_id is not null)) from public.gateways where workspace_id = _ws), '{}'::jsonb)
  ) end $$;
revoke execute on function public.tg_secret_status(uuid) from public, anon;
grant execute on function public.tg_secret_status(uuid) to authenticated;

/**
 * Libera o acesso de um pagamento confirmado pelo gateway. Idempotente: se já foi liberado, não faz nada.
 * Marca o pagamento como pago (o gatilho payments_on_paid já lança a venda → entrada no Financeiro, o evento e o total gasto),
 * cria/renova uma assinatura por grupo/canal da oferta e devolve os grupos para o servidor mandar os convites.
 * Só a função do servidor chama (depois de confirmar o status na API do gateway).
 */
create or replace function public.tg_grant_access(_payment uuid, _raw jsonb default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p public.payments; o public.offers; l public.bot_leads; g record; subs jsonb := '[]'::jsonb; ends timestamptz; sid uuid;
begin
  select * into p from public.payments where id = _payment for update;
  if not found then raise exception 'Pagamento não encontrado.'; end if;
  select * into o from public.offers where id = p.offer_id;
  select * into l from public.bot_leads where id = p.lead_id;
  if p.status = 'pago' then
    -- Já liberado: devolve os grupos ativos (o "Já paguei" reenvia o convite só para quem pagou).
    return jsonb_build_object('already', true, 'offer', o.name, 'chat_id', l.chat_id, 'groups', coalesce((
      select jsonb_agg(jsonb_build_object('subscription_id', s.id, 'chat_id', v.chat_id, 'title', v.title, 'kind', v.kind))
      from public.subscriptions s join public.vip_groups v on v.id = s.vip_group_id
      where s.payment_id = p.id and s.status = 'ativa'), '[]'::jsonb));
  end if;
  update public.payments set status = 'pago', paid_at = now(), raw = coalesce(_raw, raw), updated_at = now() where id = p.id;
  ends := case when o.access_days is null then null else now() + make_interval(days => o.access_days) end;
  for g in
    select v.* from public.vip_groups v
    where v.id in (select vip_group_id from public.offer_vip_groups where offer_id = o.id union select o.vip_group_id where o.vip_group_id is not null)
  loop
    -- Renovação: se já tem acesso ativo ao grupo, estende a partir do vencimento atual.
    select id into sid from public.subscriptions where lead_id = l.id and vip_group_id = g.id and status = 'ativa' order by ends_at desc nulls first limit 1;
    if sid is not null then
      update public.subscriptions set ends_at = case when ends_at is null or o.access_days is null then null else greatest(ends_at, now()) + make_interval(days => o.access_days) end,
             payment_id = p.id, warned_at = null where id = sid;
    else
      insert into public.subscriptions (workspace_id, lead_id, offer_id, vip_group_id, payment_id, status, starts_at, ends_at)
      values (p.workspace_id, l.id, o.id, g.id, p.id, 'ativa', now(), ends) returning id into sid;
    end if;
    subs := subs || jsonb_build_object('subscription_id', sid, 'chat_id', g.chat_id, 'title', g.title, 'kind', g.kind);
  end loop;
  update public.bot_leads set last_seen_at = now() where id = l.id;
  return jsonb_build_object('already', false, 'groups', subs, 'ends_at', ends, 'offer', o.name, 'chat_id', l.chat_id);
end $$;
revoke execute on function public.tg_grant_access(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.tg_grant_access(uuid, jsonb) to service_role;
