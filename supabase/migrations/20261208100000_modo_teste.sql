-- Modo de teste do robô: a conta de teste (o dono) percorre o funil quantas vezes quiser,
-- com PIX falso aprovado na hora, entregáveis liberados e nada contando nas métricas.
alter table public.bot_leads add column if not exists is_test boolean not null default false;
alter table public.payments add column if not exists is_test boolean not null default false;
alter table public.payments drop constraint if exists payments_status_check;
alter table public.payments add constraint payments_status_check
  check (status in ('gerado','pago','expirado','cancelado','reembolsado','falhou','teste'));

-- Eventos (start, cliques, PIX gerado, blocos do quadro…) da conta de teste não entram nos números.
create or replace function public.bot_events_skip_test() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.lead_id is not null and exists (select 1 from public.bot_leads where id = new.lead_id and is_test) then return null; end if;
  return new;
end $$;
drop trigger if exists bot_events_skip_test on public.bot_events;
create trigger bot_events_skip_test before insert on public.bot_events for each row execute function public.bot_events_skip_test();

-- PIX de teste não dispara webhooks de saída.
create or replace function public.tg_hook_payments() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_test then return null; end if;
  if tg_op = 'INSERT' then
    perform public.tg_emit_webhook(new.workspace_id, 'pix.gerado', public.tg_payment_payload(new));
  elsif new.status = 'pago' and old.status is distinct from 'pago' then
    perform public.tg_emit_webhook(new.workspace_id, 'pagamento.aprovado', public.tg_payment_payload(new));
  elsif new.status = 'expirado' and old.status = 'gerado' then
    perform public.tg_emit_webhook(new.workspace_id, 'pix.expirado', public.tg_payment_payload(new));
  end if;
  return null;
end $$;

-- Liberação: igual à anterior, mas o PIX de teste fica 'teste' em vez de 'pago'.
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
  if p.status in ('pago', 'teste') then
    return jsonb_build_object('already', true, 'offer', o.name, 'chat_id', l.chat_id, 'groups', coalesce((
      select jsonb_agg(jsonb_build_object('subscription_id', s.id, 'chat_id', v.chat_id, 'title', v.title, 'kind', v.kind))
      from public.subscriptions s join public.vip_groups v on v.id = s.vip_group_id
      where s.payment_id = p.id and s.status = 'ativa'), '[]'::jsonb),
      'deliveries', coalesce((select jsonb_agg(x.delivery) from public.offers x where x.id = any(ids) and x.delivery <> '{}'::jsonb), '[]'::jsonb));
  end if;
  -- Conta de teste: status 'teste' (os gatilhos de venda, faturamento e webhooks só olham 'pago').
  update public.payments set status = case when p.is_test then 'teste' else 'pago' end, paid_at = now(), raw = coalesce(_raw, raw), updated_at = now() where id = p.id;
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
revoke execute on function public.bot_events_skip_test() from public, anon, authenticated;
