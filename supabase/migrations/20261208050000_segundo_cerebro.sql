-- Segundo cérebro (fase 1): robô de Telegram só do dono.
-- JÁ APLICADA no banco de produção em 08/12/2026 (versão 20261208181821, nome "segundo_cerebro").
-- Este arquivo é a cópia exata do que foi aplicado, para o repositório ficar igual ao banco. Não precisa rodar de novo.

create table if not exists public.brain_bots (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null unique references auth.users(id) on delete cascade,
  workspace_id     uuid not null references public.workspaces(id) on delete cascade,
  business_id      uuid references public.businesses(id) on delete set null,
  username         text,
  telegram_bot_id  bigint unique,
  token_secret_id  uuid,
  tg_user_id       bigint,
  chat_id          bigint,
  link_code        text,
  link_expires_at  timestamptz,
  summary_on       boolean not null default true,
  summary_hour     int not null default 8 check (summary_hour between 0 and 23),
  last_summary_on  date,
  last_update_id   bigint not null default 0,
  state            jsonb not null default '{}'::jsonb,
  webhook_set_at   timestamptz,
  last_error       text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
alter table public.brain_bots enable row level security;
drop policy if exists brain_bots_select on public.brain_bots;
create policy brain_bots_select on public.brain_bots for select to authenticated using (user_id = auth.uid());

create table if not exists public.brain_secrets (
  bot_id          uuid primary key references public.brain_bots(id) on delete cascade,
  webhook_secret  text not null default encode(extensions.gen_random_bytes(24), 'hex')
);
alter table public.brain_secrets enable row level security;

create or replace function public.brain_setup() returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); ws uuid; bid uuid;
begin
  if me is null then raise exception 'Entre na sua conta.'; end if;
  select id into bid from public.brain_bots where user_id = me;
  if bid is not null then return bid; end if;
  select id into ws from public.workspaces where owner_id = me and kind = 'pessoal' order by created_at limit 1;
  if ws is null then raise exception 'Seu espaço privado não foi encontrado.'; end if;
  insert into public.brain_bots (user_id, workspace_id, business_id)
  values (me, ws, (select id from public.businesses where workspace_id = ws and kind = 'pessoal' and archived_at is null order by position limit 1))
  returning id into bid;
  insert into public.brain_secrets (bot_id) values (bid);
  return bid;
end $$;

create or replace function public.brain_store_token(_value text) returns void
language plpgsql security definer set search_path = public, vault as $$
declare me uuid := auth.uid(); bid uuid; cur uuid; v text := nullif(trim(coalesce(_value, '')), '');
begin
  if v is null then raise exception 'Informe o token.'; end if;
  select id, token_secret_id into bid, cur from public.brain_bots where user_id = me;
  if bid is null then raise exception 'Robô não encontrado.'; end if;
  if cur is not null then perform vault.update_secret(cur, v);
  else update public.brain_bots set token_secret_id = vault.create_secret(v, 'brain_token:' || bid::text, 'Superflow · Segundo cérebro') where id = bid;
  end if;
end $$;

create or replace function public.brain_link_code() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare code text := upper(substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 8));
begin
  update public.brain_bots set link_code = code, link_expires_at = now() + interval '15 minutes',
    tg_user_id = null, chat_id = null, state = '{}'::jsonb, updated_at = now()
  where user_id = auth.uid();
  if not found then raise exception 'Robô não encontrado.'; end if;
  return code;
end $$;

create or replace function public.brain_settings(_summary_on boolean, _summary_hour int, _business uuid) returns void
language plpgsql security definer set search_path = public as $$
declare ws uuid;
begin
  select workspace_id into ws from public.brain_bots where user_id = auth.uid();
  if ws is null then raise exception 'Robô não encontrado.'; end if;
  if _business is not null and not exists (select 1 from public.businesses where id = _business and workspace_id = ws) then
    raise exception 'Negócio inválido.';
  end if;
  update public.brain_bots set summary_on = coalesce(_summary_on, summary_on),
    summary_hour = greatest(0, least(23, coalesce(_summary_hour, summary_hour))), business_id = _business, updated_at = now()
  where user_id = auth.uid();
end $$;

create or replace function public.brain_unlink() returns void
language sql security definer set search_path = public as $$
  update public.brain_bots set tg_user_id = null, chat_id = null, link_code = null, state = '{}'::jsonb, updated_at = now()
  where user_id = auth.uid() $$;

revoke execute on function public.brain_setup(), public.brain_store_token(text), public.brain_link_code(),
  public.brain_settings(boolean, int, uuid), public.brain_unlink() from public, anon;
grant execute on function public.brain_setup(), public.brain_store_token(text), public.brain_link_code(),
  public.brain_settings(boolean, int, uuid), public.brain_unlink() to authenticated;

select cron.unschedule('cerebro-cron') where exists (select 1 from cron.job where jobname = 'cerebro-cron');
select cron.schedule('cerebro-cron', '* * * * *', $$
  select net.http_post(
    url := 'https://jxzogffjeedimdvcliqp.supabase.co/functions/v1/cerebro/cron',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret',
      (select decrypted_secret from vault.decrypted_secrets where name = 'telegram_cron' limit 1)),
    body := '{}'::jsonb)
$$);
