-- Widgets do iPhone: dois resumos novos no widget_data.
-- "telegram": faturamento dos robôs (hoje, ontem, mês, PIX gerados hoje e últimas vendas), estilo SharkBot.
-- "subs": assinaturas (custo por mês e próximas cobranças em 30 dias).
create or replace function public.widget_data(_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  t public.widget_tokens;
  m public.workspace_members;
  today date := (now() at time zone 'America/Sao_Paulo')::date;
  wk date := today + 7;
  mstart date := date_trunc('month', today)::date;
  fin boolean; tsk boolean; tgp boolean;
  t0 timestamptz := (today::timestamp at time zone 'America/Sao_Paulo');
  m0 timestamptz := (mstart::timestamp at time zone 'America/Sao_Paulo');
  res jsonb;
begin
  select * into t from public.widget_tokens where token = _token;
  if t.token is null then raise exception 'Token inválido. Gere um novo na aba Widgets do Superflow.'; end if;
  select * into m from public.workspace_members where workspace_id = t.workspace_id and user_id = t.user_id;
  if m.user_id is null then raise exception 'Você não faz mais parte deste espaço.'; end if;
  fin := m.role in ('owner', 'admin') or public.level_num(m.permissions->>'financeiro') >= 1;
  tsk := m.role in ('owner', 'admin') or public.level_num(m.permissions->>'tarefas') >= 1;
  tgp := m.role in ('owner', 'admin') or public.level_num(m.permissions->>'telegram') >= 1;

  res := jsonb_build_object('today', today, 'workspace', (select name from public.workspaces where id = t.workspace_id));

  if tsk then
    res := res || jsonb_build_object('tasks', coalesce((
      select jsonb_agg(jsonb_build_object('title', x.title, 'due', x.due_date, 'late', x.due_date < today) order by x.due_date nulls last, x.position)
      from (select title, due_date, position from public.tasks
            where workspace_id = t.workspace_id and deleted_at is null and status <> 'concluida'
              and (my_day_date = today or due_date <= today)
              and (assignee_id is null or assignee_id = t.user_id)
            order by due_date nulls last, position limit 30) x), '[]'::jsonb));
  end if;

  if fin then
    res := res || jsonb_build_object(
      'pagar', (select jsonb_build_object(
          'late', coalesce(sum(o) filter (where d < today), 0), 'late_n', count(*) filter (where d < today),
          'week', coalesce(sum(o) filter (where d between today and wk), 0), 'week_n', count(*) filter (where d between today and wk),
          'items', coalesce(jsonb_agg(jsonb_build_object('title', title, 'amount', o, 'date', d) order by d) filter (where d <= wk), '[]'::jsonb))
        from (select title, due_date d, amount - paid_amount o from public.payables
              where workspace_id = t.workspace_id and status in ('pendente', 'atrasado', 'parcial')) p),
      'receber', (select jsonb_build_object(
          'late', coalesce(sum(o) filter (where d < today), 0), 'late_n', count(*) filter (where d < today),
          'week', coalesce(sum(o) filter (where d between today and wk), 0), 'week_n', count(*) filter (where d between today and wk),
          'items', coalesce(jsonb_agg(jsonb_build_object('title', title, 'amount', o, 'date', d) order by d) filter (where d <= wk), '[]'::jsonb))
        from (select title, expected_date d, amount o from public.receivables
              where workspace_id = t.workspace_id and status in ('previsto', 'atrasado', 'parcial')) r),
      'month', (select jsonb_build_object(
          'in', coalesce(sum(amount) filter (where type = 'entrada'), 0),
          'out', coalesce(sum(amount) filter (where type = 'saida'), 0))
        from public.transactions
        where workspace_id = t.workspace_id and deleted_at is null and status = 'pago' and date between mstart and today),
      -- Assinaturas (Financeiro › Assinaturas): custo por mês e as próximas cobranças (30 dias).
      'subs', (select jsonb_build_object(
          'month', coalesce(sum(case recurrence when 'yearly' then amount / 12 when 'weekly' then amount * 52 / 12 else amount end), 0),
          'n', count(*),
          'items', coalesce(jsonb_agg(jsonb_build_object('title', title, 'amount', amount, 'date', due_date, 'auto', auto_pay) order by due_date)
                     filter (where due_date <= today + 30), '[]'::jsonb))
        from public.payables
        where workspace_id = t.workspace_id and is_subscription and status in ('pendente', 'atrasado', 'parcial') and recurrence <> 'none'));
  end if;

  -- Vendas dos robôs do Telegram (sem a conta de teste): hoje, ontem, mês e as últimas vendas.
  if tgp then
    res := res || jsonb_build_object('telegram', (select jsonb_build_object(
        'today', coalesce(sum(amount) filter (where paid_at >= t0), 0), 'today_n', count(*) filter (where paid_at >= t0),
        'yesterday', coalesce(sum(amount) filter (where paid_at >= t0 - interval '1 day' and paid_at < t0), 0),
        'month', coalesce(sum(amount) filter (where paid_at >= m0), 0), 'month_n', count(*) filter (where paid_at >= m0),
        'pix_today', (select count(*) from public.payments g where g.workspace_id = t.workspace_id and not g.is_test and g.created_at >= t0),
        'last', coalesce((select jsonb_agg(jsonb_build_object('amount', x.amount, 'at', x.paid_at, 'offer', x.name) order by x.paid_at desc)
                 from (select p.amount, p.paid_at, o.name from public.payments p left join public.offers o on o.id = p.offer_id
                       where p.workspace_id = t.workspace_id and p.status = 'pago' and not p.is_test order by p.paid_at desc limit 10) x), '[]'::jsonb))
      from public.payments
      where workspace_id = t.workspace_id and status = 'pago' and not is_test and paid_at >= least(m0, t0 - interval '1 day')));
  end if;

  -- Diário é pessoal (vale em qualquer espaço).
  res := res || jsonb_build_object('journal', jsonb_build_object(
    'done_today', exists (select 1 from public.journal_entries where user_id = t.user_id and day = today),
    'scores', coalesce((
      select jsonb_agg(jsonb_build_object('day', e.day, 'score', (e.answers->>q.id::text)::numeric) order by e.day)
      from public.journal_entries e
      join lateral (select id from public.journal_questions where user_id = t.user_id and kind = 'nota' order by active desc, position limit 1) q on true
      where e.user_id = t.user_id and e.day > today - 7 and (e.answers->>q.id::text) ~ '^\d+(\.\d+)?$'), '[]'::jsonb)));
  return res;
end $$;
revoke all on function public.widget_data(text) from public;
grant execute on function public.widget_data(text) to anon, authenticated;
