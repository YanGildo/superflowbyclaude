-- Segundo cérebro (fase 2): texto livre com a API do Claude (Haiku), confirmação antes de gravar e teto de gasto por mês.
-- A chave da API fica no cofre (Vault); o gasto do mês é contado aqui. Passou do teto, o robô volta a só botões.

alter table public.brain_bots
  add column if not exists ai_key_secret_id uuid,
  add column if not exists ai_on            boolean not null default true,
  add column if not exists ai_cap_brl       numeric(10,2) not null default 20 check (ai_cap_brl >= 0),
  add column if not exists ai_month         text,                       -- 'yyyy-mm' do contador abaixo
  add column if not exists ai_cost_brl      numeric(12,4) not null default 0,
  add column if not exists ai_calls         int not null default 0,
  add column if not exists ai_cap_warned    text;                       -- mês em que o aviso de teto já foi mandado

/** Guarda a chave da API do Claude no cofre (nunca volta para o navegador). */
create or replace function public.brain_store_ai_key(_value text) returns void
language plpgsql security definer set search_path = public, vault as $$
declare me uuid := auth.uid(); bid uuid; cur uuid; v text := nullif(trim(coalesce(_value, '')), '');
begin
  if v is null then raise exception 'Informe a chave.'; end if;
  select id, ai_key_secret_id into bid, cur from public.brain_bots where user_id = me;
  if bid is null then raise exception 'Robô não encontrado.'; end if;
  if cur is not null then perform vault.update_secret(cur, v);
  else update public.brain_bots set ai_key_secret_id = vault.create_secret(v, 'brain_ai_key:' || bid::text, 'Superflow · Segundo cérebro · API do Claude') where id = bid;
  end if;
end $$;

/** Liga/desliga a IA e muda o teto do mês (R$). */
create or replace function public.brain_ai_settings(_on boolean, _cap numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.brain_bots set ai_on = coalesce(_on, ai_on), ai_cap_brl = greatest(0, least(1000, coalesce(_cap, ai_cap_brl))), updated_at = now()
  where user_id = auth.uid();
  if not found then raise exception 'Robô não encontrado.'; end if;
end $$;

/** Soma o gasto de uma chamada (só o servidor). Mês novo zera o contador. */
create or replace function public.brain_ai_usage(_bot uuid, _month text, _brl numeric) returns numeric
language sql security definer set search_path = public as $$
  update public.brain_bots set
    ai_cost_brl = case when ai_month = _month then ai_cost_brl + _brl else _brl end,
    ai_calls    = case when ai_month = _month then ai_calls + 1 else 1 end,
    ai_month    = _month
  where id = _bot
  returning ai_cost_brl $$;

revoke execute on function public.brain_store_ai_key(text), public.brain_ai_settings(boolean, numeric), public.brain_ai_usage(uuid, text, numeric) from public, anon;
grant execute on function public.brain_store_ai_key(text), public.brain_ai_settings(boolean, numeric) to authenticated;
revoke execute on function public.brain_ai_usage(uuid, text, numeric) from authenticated;
grant execute on function public.brain_ai_usage(uuid, text, numeric) to service_role;
