-- Histórico de versões do Quadro: cada "Salvar" guarda uma cópia do quadro (até 60 por fluxo).
create table if not exists public.tg_board_versions (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  flow_id      uuid not null references public.bot_flows(id) on delete cascade,
  board        jsonb not null,
  note         text check (note is null or char_length(note) <= 120),
  blocks       int not null default 0,
  created_by   uuid default auth.uid(),
  created_at   timestamptz not null default now()
);
create index if not exists tg_board_versions_flow_idx on public.tg_board_versions (flow_id, created_at desc);
alter table public.tg_board_versions enable row level security;
create policy tg_board_versions_read on public.tg_board_versions for select using (member_level(workspace_id, 'telegram') >= 1);
create policy tg_board_versions_insert on public.tg_board_versions for insert with check (member_level(workspace_id, 'telegram') >= 2);
create policy tg_board_versions_delete on public.tg_board_versions for delete using (member_level(workspace_id, 'telegram') >= 2);

-- Mantém só as 60 últimas versões de cada fluxo.
create or replace function public.tg_board_versions_trim()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.tg_board_versions where flow_id = new.flow_id and id in (
    select id from public.tg_board_versions where flow_id = new.flow_id order by created_at desc offset 60);
  return null;
end $$;
drop trigger if exists tg_board_versions_trim on public.tg_board_versions;
create trigger tg_board_versions_trim after insert on public.tg_board_versions for each row execute function public.tg_board_versions_trim();
