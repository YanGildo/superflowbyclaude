-- Telegram, fase "Remarketing e Meus grupos": campanhas para a base de leads e envios/agendamentos nos grupos.

-- Campanhas: público, contadores e receita atribuída.
alter table public.remarketing_campaigns alter column message set default '{}'::jsonb;
alter table public.remarketing_campaigns add column if not exists total_count int not null default 0;
alter table public.remarketing_campaigns add column if not exists failed_count int not null default 0;
alter table public.remarketing_campaigns add column if not exists blocked_count int not null default 0;
alter table public.remarketing_campaigns add column if not exists started_at timestamptz;
alter table public.remarketing_campaigns add column if not exists finished_at timestamptz;
alter table public.remarketing_sends drop constraint if exists remarketing_sends_status_check;
alter table public.remarketing_sends add constraint remarketing_sends_status_check check (status in ('pendente','enviado','falhou','convertido','bloqueado'));
create index if not exists remarketing_sends_pending on public.remarketing_sends(campaign_id, status);
alter table public.payments add column if not exists campaign_id uuid references public.remarketing_campaigns(id) on delete set null;

-- Mensagem de boas-vindas dentro do grupo (quando alguém entra).
alter table public.vip_groups add column if not exists welcome_text text;

-- Posts nos grupos/canais: enviar agora ou agendar.
create table if not exists public.group_posts (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references public.workspaces(id) on delete cascade,
  vip_group_id  uuid not null references public.vip_groups(id) on delete cascade,
  text          text,
  media         jsonb not null default '[]'::jsonb,
  buttons       jsonb not null default '[]'::jsonb,
  pin           boolean not null default false,
  scheduled_at  timestamptz not null default now(),
  status        text not null default 'agendado' check (status in ('agendado','enviando','enviado','erro','cancelado')),
  sent_at       timestamptz,
  error         text,
  created_at    timestamptz not null default now()
);
create index if not exists group_posts_due on public.group_posts(status, scheduled_at);
alter table public.group_posts enable row level security;
drop policy if exists group_posts_read on public.group_posts;
drop policy if exists group_posts_write on public.group_posts;
create policy group_posts_read on public.group_posts for select using (public.member_level(workspace_id, 'telegram') >= 1);
create policy group_posts_write on public.group_posts for all using (public.member_level(workspace_id, 'telegram') >= 2)
  with check (public.member_level(workspace_id, 'telegram') >= 2);
revoke all on public.group_posts from anon;
grant select, insert, update, delete on public.group_posts to authenticated;

/** Leads de um público (sem quem bloqueou o robô). */
create or replace function public.tg_audience(_bot uuid, _audience jsonb) returns setof uuid
language sql stable security definer set search_path = public as $$
  select l.id from public.bot_leads l
  where l.bot_id = _bot and not l.is_blocked
    and (coalesce((_audience->>'since_days')::int, 0) = 0 or l.first_seen_at >= now() - make_interval(days => (_audience->>'since_days')::int))
    and case coalesce(_audience->>'type', 'todos')
      when 'nao_pagaram' then l.total_spent = 0
      when 'pix_pendente' then l.total_spent = 0 and exists (select 1 from public.payments p where p.lead_id = l.id and p.status in ('gerado','expirado'))
      when 'compradores' then l.total_spent > 0
      when 'ex_clientes' then l.total_spent > 0 and not exists (select 1 from public.subscriptions s where s.lead_id = l.id and s.status = 'ativa')
      when 'vips' then exists (select 1 from public.subscriptions s where s.lead_id = l.id and s.status = 'ativa')
      else true end
$$;
revoke execute on function public.tg_audience(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.tg_audience(uuid, jsonb) to service_role;

/** Quantas pessoas a campanha vai atingir (para a tela mostrar antes de enviar). */
create or replace function public.tg_audience_count(_bot uuid, _audience jsonb) returns int
language plpgsql stable security definer set search_path = public as $$
declare ws uuid;
begin
  select workspace_id into ws from public.bots where id = _bot;
  if ws is null or public.member_level(ws, 'telegram') < 1 then return 0; end if;
  return (select count(*) from public.tg_audience(_bot, _audience));
end $$;
revoke execute on function public.tg_audience_count(uuid, jsonb) from public, anon;
grant execute on function public.tg_audience_count(uuid, jsonb) to authenticated;

/** Agendador: monta a lista de envio da campanha (uma vez) e marca como "enviando". */
create or replace function public.tg_campaign_fill(_campaign uuid) returns int
language plpgsql security definer set search_path = public as $$
declare c public.remarketing_campaigns; n int;
begin
  select * into c from public.remarketing_campaigns where id = _campaign for update;
  if not found or c.status <> 'agendado' then return 0; end if;
  insert into public.remarketing_sends (campaign_id, lead_id, workspace_id)
  select c.id, a, c.workspace_id from public.tg_audience(c.bot_id, c.audience) a
  on conflict do nothing;
  select count(*) into n from public.remarketing_sends where campaign_id = c.id;
  update public.remarketing_campaigns set status = 'enviando', total_count = n, started_at = coalesce(started_at, now()) where id = c.id;
  return n;
end $$;
revoke execute on function public.tg_campaign_fill(uuid) from public, anon, authenticated;
grant execute on function public.tg_campaign_fill(uuid) to service_role;

/** Números de cada campanha: enviados, falhas, bloqueados, vendas e receita. */
create or replace function public.tg_campaign_stats(_ws uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.member_level(_ws, 'telegram') < 1 then '{}'::jsonb else coalesce((
    select jsonb_object_agg(c.id, jsonb_build_object(
      'enviados', (select count(*) from public.remarketing_sends s where s.campaign_id = c.id and s.status in ('enviado','convertido')),
      'pendentes', (select count(*) from public.remarketing_sends s where s.campaign_id = c.id and s.status = 'pendente'),
      'falhas', (select count(*) from public.remarketing_sends s where s.campaign_id = c.id and s.status = 'falhou'),
      'bloqueados', (select count(*) from public.remarketing_sends s where s.campaign_id = c.id and s.status = 'bloqueado'),
      'vendas', (select count(*) from public.payments p where p.campaign_id = c.id and p.status = 'pago'),
      'receita', (select coalesce(sum(amount), 0) from public.payments p where p.campaign_id = c.id and p.status = 'pago')))
    from public.remarketing_campaigns c where c.workspace_id = _ws), '{}'::jsonb) end $$;
revoke execute on function public.tg_campaign_stats(uuid) from public, anon;
grant execute on function public.tg_campaign_stats(uuid) to authenticated;
