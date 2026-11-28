-- Telegram, fase "Painel e vendas": fluxos (vários robôs no mesmo fluxo), mensagens personalizadas,
-- mídia das mensagens, conversa com o lead, renovação/expulsão automáticas.

-- Fluxo: um fluxo pode ser usado por vários robôs (bots.default_flow_id). As configurações ficam em settings.
alter table public.bot_flows alter column bot_id drop not null;
alter table public.bot_flows add column if not exists settings jsonb not null default '{}'::jsonb;
alter table public.bot_flows add column if not exists business_id uuid references public.businesses(id) on delete set null;

-- Planos (ofertas) passam a pertencer ao fluxo.
alter table public.offers add column if not exists flow_id uuid references public.bot_flows(id) on delete cascade;
create index if not exists offers_flow_idx on public.offers(flow_id);

-- Tipo do pagamento (para medir conversão por etapa) e controle dos avisos de renovação.
alter table public.payments add column if not exists kind text not null default 'inicial';
alter table public.subscriptions add column if not exists notices jsonb not null default '[]'::jsonb;
create index if not exists subscriptions_ends_idx on public.subscriptions(status, ends_at);
create index if not exists bot_events_ws_at_idx on public.bot_events(workspace_id, at desc);
create index if not exists bot_messages_lead_idx on public.bot_messages(lead_id, at);

-- Leva o texto de boas-vindas dos robôs que já existem para um fluxo próprio (uma vez só).
do $$
declare b record; f uuid;
begin
  for b in select * from public.bots where default_flow_id is null loop
    insert into public.bot_flows (workspace_id, bot_id, business_id, name, settings)
    values (b.workspace_id, b.id, b.business_id, 'Fluxo — ' || b.name,
            jsonb_strip_nulls(jsonb_build_object('welcome_text', b.welcome_text)))
    returning id into f;
    update public.bots set default_flow_id = f where id = b.id;
    update public.offers set flow_id = f where bot_id = b.id and flow_id is null;
  end loop;
end $$;

-- Senha interna do agendador (renovações). Fica no cofre; só o banco e a função do servidor leem.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'telegram_cron') then
    perform vault.create_secret(replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), 'telegram_cron', 'Superflow · agendador do Telegram');
  end if;
end $$;

create or replace function public.tg_cron_secret() returns text
language sql stable security definer set search_path = public, vault as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'telegram_cron' limit 1 $$;
revoke execute on function public.tg_cron_secret() from public, anon, authenticated;
grant execute on function public.tg_cron_secret() to service_role;

/** Painel: números do período, por status do PIX (todas as gateways juntas). */
create or replace function public.tg_summary(_ws uuid, _since timestamptz) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.member_level(_ws, 'telegram') < 1 then '{}'::jsonb else jsonb_build_object(
    'gerados', (select count(*) from public.payments where workspace_id = _ws and created_at >= _since),
    'gerados_valor', (select coalesce(sum(amount), 0) from public.payments where workspace_id = _ws and created_at >= _since),
    'pagos', (select count(*) from public.payments where workspace_id = _ws and status = 'pago' and coalesce(paid_at, created_at) >= _since),
    'pagos_valor', (select coalesce(sum(amount), 0) from public.payments where workspace_id = _ws and status = 'pago' and coalesce(paid_at, created_at) >= _since),
    'pendentes', (select count(*) from public.payments where workspace_id = _ws and status = 'gerado' and created_at >= _since),
    'pendentes_valor', (select coalesce(sum(amount), 0) from public.payments where workspace_id = _ws and status = 'gerado' and created_at >= _since),
    'starts', (select count(*) from public.bot_events where workspace_id = _ws and type = 'start' and at >= _since),
    'leads_novos', (select count(*) from public.bot_leads where workspace_id = _ws and first_seen_at >= _since),
    'faturamento_total', (select coalesce(sum(amount), 0) from public.payments where workspace_id = _ws and status = 'pago'),
    'por_dia', coalesce((select jsonb_agg(jsonb_build_object('dia', d, 'valor', v) order by d) from (
        select (coalesce(paid_at, created_at) at time zone 'America/Sao_Paulo')::date d, sum(amount) v
        from public.payments where workspace_id = _ws and status = 'pago' and coalesce(paid_at, created_at) >= now() - interval '7 days'
        group by 1) x), '[]'::jsonb)
  ) end $$;
revoke execute on function public.tg_summary(uuid, timestamptz) from public, anon;
grant execute on function public.tg_summary(uuid, timestamptz) to authenticated;

/** Clientes: contagem por situação (novo, pendente, pago, bloqueado). */
create or replace function public.tg_lead_counts(_ws uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.member_level(_ws, 'telegram') < 1 then '{}'::jsonb else (
    select jsonb_build_object(
      'total', count(*),
      'bloqueados', count(*) filter (where l.is_blocked),
      'pagos', count(*) filter (where not l.is_blocked and l.total_spent > 0),
      'pendentes', count(*) filter (where not l.is_blocked and l.total_spent = 0 and exists (select 1 from public.payments p where p.lead_id = l.id and p.status = 'gerado')),
      'novos', count(*) filter (where not l.is_blocked and l.total_spent = 0 and not exists (select 1 from public.payments p where p.lead_id = l.id)))
    from public.bot_leads l where l.workspace_id = _ws) end $$;
revoke execute on function public.tg_lead_counts(uuid) from public, anon;
grant execute on function public.tg_lead_counts(uuid) to authenticated;

-- Pasta de mídias das mensagens do bot (imagens, vídeos, áudios). Leitura pública (o Telegram precisa baixar),
-- escrita só por quem edita o Telegram do espaço (pasta = id do espaço).
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit)
    values ('telegram-media', 'telegram-media', true, 52428800)
    on conflict (id) do nothing;
    drop policy if exists tg_media_write on storage.objects;
    drop policy if exists tg_media_update on storage.objects;
    drop policy if exists tg_media_delete on storage.objects;
    create policy tg_media_write on storage.objects for insert to authenticated
      with check (bucket_id = 'telegram-media' and public.member_level(((storage.foldername(name))[1])::uuid, 'telegram') >= 2);
    create policy tg_media_update on storage.objects for update to authenticated
      using (bucket_id = 'telegram-media' and public.member_level(((storage.foldername(name))[1])::uuid, 'telegram') >= 2);
    create policy tg_media_delete on storage.objects for delete to authenticated
      using (bucket_id = 'telegram-media' and public.member_level(((storage.foldername(name))[1])::uuid, 'telegram') >= 2);
  end if;
end $$;

-- Renovação zera os avisos já enviados (para avisar de novo no próximo vencimento).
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
             payment_id = p.id, warned_at = null, notices = '[]'::jsonb where id = sid returning ends_at into ends;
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
