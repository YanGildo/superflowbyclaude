-- Quadro do Telegram: o robô segue blocos e setas desenhados no Superflow.
-- tg_board_state: o que cada pessoa escolheu no fluxo (plano, desconto, order bump).
-- tg_board_runs: fila de tempo (espera, "não pagou em X min", "pagou → próximo bloco").
-- Só o servidor (service role) lê e grava; o painel não precisa acessar.

create table if not exists public.tg_board_state (
  lead_id    uuid not null references public.bot_leads(id) on delete cascade,
  flow_id    uuid not null references public.bot_flows(id) on delete cascade,
  ctx        jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (lead_id, flow_id)
);
alter table public.tg_board_state enable row level security;

create table if not exists public.tg_board_runs (
  id             bigint generated always as identity primary key,
  workspace_id   uuid not null references public.workspaces(id) on delete cascade,
  bot_id         uuid not null references public.bots(id) on delete cascade,
  lead_id        uuid not null references public.bot_leads(id) on delete cascade,
  flow_id        uuid not null references public.bot_flows(id) on delete cascade,
  node_id        text not null,
  handle         text not null default 'out',
  status         text not null default 'agendado' check (status in ('agendado', 'aguardando', 'rodando', 'feito', 'cancelado', 'erro')),
  due_at         timestamptz,
  payment_id     uuid references public.payments(id) on delete cascade,
  ctx            jsonb not null default '{}'::jsonb,
  cancel_if_paid boolean not null default false,
  created_at     timestamptz not null default now()
);
create index if not exists tg_board_runs_due_idx on public.tg_board_runs (due_at) where status = 'agendado';
create index if not exists tg_board_runs_payment_idx on public.tg_board_runs (payment_id) where payment_id is not null;
alter table public.tg_board_runs enable row level security;

-- Números de cada bloco no quadro (quantas vezes rodou / quantos toques por saída), por fluxo.
create or replace function public.tg_board_stats(_flow uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not exists (
    select 1 from public.bot_flows f where f.id = _flow and public.member_level(f.workspace_id, 'telegram') >= 1
  ) then '{}'::jsonb else coalesce((
    select jsonb_object_agg(k, v) from (
      select meta ->> 'quadro' as k, jsonb_build_object('toques', count(*)) as v
      from public.bot_events where type = 'clique' and meta ? 'quadro'
        and bot_id in (select id from public.bots where default_flow_id = _flow)
      group by 1
    ) x where k is not null), '{}'::jsonb) end $$;
revoke execute on function public.tg_board_stats(uuid) from public, anon;
grant execute on function public.tg_board_stats(uuid) to authenticated;
