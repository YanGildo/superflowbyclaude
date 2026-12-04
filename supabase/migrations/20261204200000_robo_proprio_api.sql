-- Robô próprio (feito fora do Superflow) mandando dados por API: leads, cliques, vendas e eventos.

alter table public.bots drop constraint if exists bots_mode_check;
alter table public.bots add constraint bots_mode_check check (mode in ('ativo', 'registro', 'externo'));

-- O que o robô diz que faz (ex.: {"recursos":["vendas","leads"],"versao":"1.2"}) e quando mandou dados por último.
alter table public.bots add column if not exists capabilities jsonb not null default '{}'::jsonb;
alter table public.bots add column if not exists last_ingest_at timestamptz;
-- Só o começo da chave (para reconhecer qual é). A chave inteira nunca fica guardada.
alter table public.bots add column if not exists api_key_prefix text;
alter table public.bots add column if not exists api_key_created_at timestamptz;

-- Chave de integração: só o hash (sha-256). Sem política RLS: só o servidor (service_role) lê.
create table if not exists public.bot_api_keys (
  bot_id       uuid primary key references public.bots(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  key_hash     text not null unique,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.bot_api_keys enable row level security;
revoke all on public.bot_api_keys from anon, authenticated;

-- Venda de robô próprio sem oferta cadastrada: usa o nome do produto que o robô mandou.
create or replace function public.payments_on_paid()
returns trigger language plpgsql set search_path = public as $$
declare v_offer public.offers%rowtype; v_lead public.bot_leads%rowtype; v_gw public.gateways%rowtype;
begin
  if new.status = 'pago' and old.status is distinct from 'pago' then
    new.paid_at := coalesce(new.paid_at, now());
    select * into v_offer from public.offers where id = new.offer_id;
    select * into v_lead  from public.bot_leads where id = new.lead_id;
    select * into v_gw    from public.gateways where id = new.gateway_id;
    new.fee := coalesce(new.fee, round(v_gw.fee_fixed + new.amount * v_gw.fee_percent / 100, 2));

    insert into public.bot_events (workspace_id, bot_id, lead_id, type, offer_id, payment_id, amount)
    values (new.workspace_id, new.bot_id, new.lead_id, 'pix_pago', new.offer_id, new.id, new.amount);

    insert into public.sales (workspace_id, business_id, contact_id, offer_id, customer_name, product_name,
                              amount, method, status, paid_at, channel, payment_id, account_id)
    values (new.workspace_id, v_offer.business_id, v_lead.contact_id, new.offer_id,
            trim(coalesce(v_lead.first_name,'') || ' ' || coalesce(v_lead.last_name,'')),
            coalesce(v_offer.name, nullif(new.raw->>'produto', ''), 'Venda Telegram'), new.amount,
            coalesce(nullif(new.raw->>'metodo', ''), 'Pix'), 'pago', new.paid_at,
            'telegram', new.id, v_gw.account_id)
    on conflict (payment_id) do nothing;

    update public.bot_leads set total_spent = total_spent + new.amount where id = new.lead_id;
  elsif new.status = 'expirado' and old.status = 'gerado' then
    insert into public.bot_events (workspace_id, bot_id, lead_id, type, offer_id, payment_id, amount)
    values (new.workspace_id, new.bot_id, new.lead_id, 'pix_expirado', new.offer_id, new.id, new.amount);
  end if;
  return new;
end $$;

-- Números de um robô próprio (para o cartão em Meus robôs). Respeita quem pode ver o espaço.
create or replace function public.tg_external_stats(_bot uuid)
returns table (leads bigint, cliques bigint, eventos bigint, pix bigint, pagos bigint, receita numeric)
language sql stable security invoker set search_path = public as $$
  select
    (select count(*) from bot_leads where bot_id = _bot),
    (select count(*) from bot_events where bot_id = _bot and type = 'clique'),
    (select count(*) from bot_events where bot_id = _bot and type = 'externo'),
    (select count(*) from payments where bot_id = _bot),
    (select count(*) from payments where bot_id = _bot and status = 'pago'),
    (select coalesce(sum(amount), 0) from payments where bot_id = _bot and status = 'pago');
$$;
grant execute on function public.tg_external_stats(uuid) to authenticated;
