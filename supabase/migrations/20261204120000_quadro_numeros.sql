-- Números de cada bloco do quadro: quantas pessoas viram, quantos toques (por saída) e, no bloco PIX,
-- quantos PIX foram gerados, quantos pagos e quanto entrou. _days = últimos N dias (null = tudo).
-- O robô grava em bot_events (type = 'quadro', meta: quadro = bloco, acao = visto | toque, saida = botão).
create index if not exists bot_events_quadro_idx on public.bot_events (bot_id, created_at) where type = 'quadro';

drop function if exists public.tg_board_stats(uuid);
create or replace function public.tg_board_stats(_flow uuid, _days int default null) returns jsonb
language sql stable security definer set search_path = public as $$
  with ok as (
    select 1 from public.bot_flows f where f.id = _flow and public.member_level(f.workspace_id, 'telegram') >= 1
  ), since as (
    select case when _days is null then '-infinity'::timestamptz else now() - make_interval(days => _days) end as t
  ), ev as (
    select e.meta ->> 'quadro' as node, e.meta ->> 'acao' as acao, coalesce(e.meta ->> 'saida', '') as saida, e.lead_id
    from public.bot_events e, since
    where exists (select 1 from ok) and e.type = 'quadro' and e.created_at >= since.t
      and e.bot_id in (select id from public.bots where default_flow_id = _flow)
  ), base as (
    select node,
      count(distinct lead_id) filter (where acao = 'visto') as pessoas,
      count(*) filter (where acao = 'visto') as vistos,
      count(*) filter (where acao = 'toque') as toques
    from ev where node is not null group by node
  ), outs as (
    select node, jsonb_object_agg(saida, n) as saidas from (
      select node, saida, count(*) as n from ev where acao = 'toque' and saida <> '' group by 1, 2
    ) s group by node
  ), pix as (
    select r.node_id as node, count(*) as gerados,
      count(*) filter (where p.status = 'pago') as pagos,
      coalesce(sum(p.amount) filter (where p.status = 'pago'), 0) as receita
    from public.tg_board_runs r join public.payments p on p.id = r.payment_id, since
    where exists (select 1 from ok) and r.flow_id = _flow and r.handle = 'paid' and r.created_at >= since.t
    group by r.node_id
  ), nodes as (
    select node from base union select node from pix
  )
  select coalesce(jsonb_object_agg(n.node, jsonb_strip_nulls(jsonb_build_object(
    'pessoas', coalesce(b.pessoas, 0), 'vistos', coalesce(b.vistos, 0), 'toques', coalesce(b.toques, 0),
    'saidas', o.saidas, 'pix', x.gerados, 'pagos', x.pagos, 'receita', x.receita
  ))), '{}'::jsonb)
  from nodes n left join base b using (node) left join outs o using (node) left join pix x using (node)
$$;
revoke execute on function public.tg_board_stats(uuid, int) from public, anon;
grant execute on function public.tg_board_stats(uuid, int) to authenticated;
