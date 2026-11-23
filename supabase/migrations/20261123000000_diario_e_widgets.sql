-- Diário (feedback diário, privado por pessoa) + widgets do iPhone (Scriptable) via token pessoal.

-- ───────────────────────── Diário ─────────────────────────
create table if not exists public.journal_questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  text text not null check (length(trim(text)) > 0),
  kind text not null default 'texto' check (kind in ('texto', 'nota')),
  position int not null default 0,
  -- Pergunta removida some do formulário, mas as respostas antigas continuam com o texto dela.
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists journal_questions_user on public.journal_questions (user_id, position);

create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day date not null,
  answers jsonb not null default '{}'::jsonb,   -- { "<question_id>": "texto" | número }
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, day)
);

alter table public.journal_questions enable row level security;
alter table public.journal_entries enable row level security;
drop policy if exists journal_questions_own on public.journal_questions;
create policy journal_questions_own on public.journal_questions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists journal_entries_own on public.journal_entries;
create policy journal_entries_own on public.journal_entries for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.journal_questions, public.journal_entries to authenticated;

-- ───────────────────────── Widgets ─────────────────────────
-- Token secreto que vai dentro do script do Scriptable. Cada token lê só o resumo de um espaço.
create table if not exists public.widget_tokens (
  token text primary key default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, workspace_id)
);
alter table public.widget_tokens enable row level security;
drop policy if exists widget_tokens_own on public.widget_tokens;
create policy widget_tokens_own on public.widget_tokens for all
  using (user_id = auth.uid()) with check (user_id = auth.uid()
    and exists (select 1 from public.workspace_members m where m.workspace_id = widget_tokens.workspace_id and m.user_id = auth.uid()));
grant select, insert, delete on public.widget_tokens to authenticated;

/** Resumo do dia para os widgets. Chamado sem login (anon), autenticado só pelo token. */
create or replace function public.widget_data(_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  t public.widget_tokens;
  m public.workspace_members;
  today date := (now() at time zone 'America/Sao_Paulo')::date;
  wk date := today + 7;
  mstart date := date_trunc('month', today)::date;
  fin boolean; tsk boolean;
  res jsonb;
begin
  select * into t from public.widget_tokens where token = _token;
  if t.token is null then raise exception 'Token inválido. Gere um novo na aba Widgets do Superflow.'; end if;
  select * into m from public.workspace_members where workspace_id = t.workspace_id and user_id = t.user_id;
  if m.user_id is null then raise exception 'Você não faz mais parte deste espaço.'; end if;
  fin := m.role in ('owner', 'admin') or public.level_num(m.permissions->>'financeiro') >= 1;
  tsk := m.role in ('owner', 'admin') or public.level_num(m.permissions->>'tarefas') >= 1;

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
        where workspace_id = t.workspace_id and deleted_at is null and status = 'pago' and date between mstart and today));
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
