-- Telegram, fase "Conversão": upsell, downsell, order bump, prévias que somem e packs.

-- Papel do produto no fluxo: plano (aparece no /start), upsell, bump (adicional antes do PIX) ou pack (avulso).
alter table public.offers add column if not exists role text not null default 'plano';
do $$ begin
  alter table public.offers add constraint offers_role_chk check (role in ('plano', 'upsell', 'bump', 'pack'));
exception when duplicate_object then null; end $$;

-- Pagamento: produtos adicionais (order bump) e a etapa que gerou a venda (upsell/downsell).
alter table public.payments add column if not exists extra_offer_ids uuid[] not null default '{}';
alter table public.payments add column if not exists step_id uuid;

-- Etapas de conversão do fluxo.
create table if not exists public.flow_steps (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  flow_id      uuid not null references public.bot_flows(id) on delete cascade,
  kind         text not null check (kind in ('upsell', 'downsell', 'bump', 'preview')),
  position     int not null default 0,
  enabled      boolean not null default true,
  delay_min    int not null default 0 check (delay_min between 0 and 10080),
  message      text,
  media        jsonb not null default '[]'::jsonb,
  offer_id     uuid references public.offers(id) on delete set null,
  discount     numeric(5,2) not null default 0 check (discount between 0 and 90),
  options      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index if not exists flow_steps_flow_idx on public.flow_steps(flow_id, kind, position);

-- Fila do que o robô vai mandar depois (downsell X minutos após o /start, upsell após a compra).
create table if not exists public.step_sends (
  id           bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  step_id      uuid not null references public.flow_steps(id) on delete cascade,
  lead_id      uuid not null references public.bot_leads(id) on delete cascade,
  bot_id       uuid references public.bots(id) on delete cascade,
  payment_id   uuid references public.payments(id) on delete set null,
  status       text not null default 'agendado',  -- agendado, enviado, aceito, recusado, pulado, erro
  due_at       timestamptz not null default now(),
  sent_at      timestamptz,
  created_at   timestamptz not null default now()
);
create unique index if not exists step_sends_once on public.step_sends(step_id, lead_id, coalesce(payment_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index if not exists step_sends_due on public.step_sends(status, due_at);

alter table public.flow_steps enable row level security;
alter table public.step_sends enable row level security;
drop policy if exists flow_steps_read on public.flow_steps;
drop policy if exists flow_steps_write on public.flow_steps;
drop policy if exists step_sends_read on public.step_sends;
create policy flow_steps_read on public.flow_steps for select using (public.member_level(workspace_id, 'telegram') >= 1);
create policy flow_steps_write on public.flow_steps for all using (public.member_level(workspace_id, 'telegram') >= 2)
  with check (public.member_level(workspace_id, 'telegram') >= 2);
create policy step_sends_read on public.step_sends for select using (public.member_level(workspace_id, 'telegram') >= 1);
revoke all on public.flow_steps, public.step_sends from anon;
grant select, insert, update, delete on public.flow_steps to authenticated;
grant select on public.step_sends to authenticated;

-- Liberação: agora inclui os grupos do order bump (cada grupo com o prazo do seu produto) e devolve
-- o conteúdo dos packs (texto/mídia de entrega) para o servidor mandar.
create or replace function public.tg_grant_access(_payment uuid, _raw jsonb default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p public.payments; o public.offers; l public.bot_leads; g record; subs jsonb := '[]'::jsonb;
        ends timestamptz; last_end timestamptz; sid uuid; ids uuid[];
begin
  select * into p from public.payments where id = _payment for update;
  if not found then raise exception 'Pagamento não encontrado.'; end if;
  select * into o from public.offers where id = p.offer_id;
  select * into l from public.bot_leads where id = p.lead_id;
  ids := array_remove(array[p.offer_id] || coalesce(p.extra_offer_ids, '{}'), null);
  if p.status = 'pago' then
    return jsonb_build_object('already', true, 'offer', o.name, 'chat_id', l.chat_id, 'groups', coalesce((
      select jsonb_agg(jsonb_build_object('subscription_id', s.id, 'chat_id', v.chat_id, 'title', v.title, 'kind', v.kind))
      from public.subscriptions s join public.vip_groups v on v.id = s.vip_group_id
      where s.payment_id = p.id and s.status = 'ativa'), '[]'::jsonb),
      'deliveries', coalesce((select jsonb_agg(x.delivery) from public.offers x where x.id = any(ids) and x.delivery <> '{}'::jsonb), '[]'::jsonb));
  end if;
  update public.payments set status = 'pago', paid_at = now(), raw = coalesce(_raw, raw), updated_at = now() where id = p.id;
  for g in
    select distinct on (v.id) v.*, x.id as src_offer, x.access_days as days
    from public.offer_vip_groups ov join public.vip_groups v on v.id = ov.vip_group_id join public.offers x on x.id = ov.offer_id
    where ov.offer_id = any(ids)
    order by v.id, (x.access_days is null) desc, x.access_days desc
  loop
    ends := case when g.days is null then null else now() + make_interval(days => g.days) end;
    -- Renovação: se já tem acesso ativo ao grupo, estende a partir do vencimento atual.
    select id into sid from public.subscriptions where lead_id = l.id and vip_group_id = g.id and status = 'ativa' order by ends_at desc nulls first limit 1;
    if sid is not null then
      update public.subscriptions set ends_at = case when ends_at is null or g.days is null then null else greatest(ends_at, now()) + make_interval(days => g.days) end,
             payment_id = p.id, warned_at = null, notices = '[]'::jsonb where id = sid returning ends_at into ends;
    else
      insert into public.subscriptions (workspace_id, lead_id, offer_id, vip_group_id, payment_id, status, starts_at, ends_at)
      values (p.workspace_id, l.id, g.src_offer, g.id, p.id, 'ativa', now(), ends) returning id into sid;
    end if;
    if g.src_offer = p.offer_id then last_end := ends; end if;
    subs := subs || jsonb_build_object('subscription_id', sid, 'chat_id', g.chat_id, 'title', g.title, 'kind', g.kind);
  end loop;
  update public.bot_leads set last_seen_at = now() where id = l.id;
  if p.kind in ('upsell', 'downsell') and p.bot_id is not null then
    insert into public.bot_events (workspace_id, bot_id, lead_id, type, offer_id, payment_id, amount)
    values (p.workspace_id, p.bot_id, l.id, (case when p.kind = 'upsell' then 'upsell_aceito' else 'downsell_aceito' end)::public.bot_event_type, o.id, p.id, p.amount);
  end if;
  return jsonb_build_object('already', false, 'groups', subs, 'ends_at', last_end, 'offer', o.name, 'chat_id', l.chat_id,
    'deliveries', coalesce((select jsonb_agg(x.delivery) from public.offers x where x.id = any(ids) and x.delivery <> '{}'::jsonb), '[]'::jsonb));
end $$;
revoke execute on function public.tg_grant_access(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.tg_grant_access(uuid, jsonb) to service_role;
