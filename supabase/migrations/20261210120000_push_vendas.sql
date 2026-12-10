-- Notificação push no celular (app instalado na tela inicial): "Venda aprovada" a cada PIX pago e botão de teste.
-- Chaves VAPID e o segredo do aviso ficam no cofre (vault); nada disso vai para o código nem para a tela.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  endpoint text not null unique check (length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  device text check (length(device) <= 200),
  sales boolean not null default true,
  failures int not null default 0,
  last_ok_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_ws_idx on public.push_subscriptions (workspace_id);
alter table public.push_subscriptions enable row level security;
-- Cada pessoa vê e mexe só nos próprios aparelhos (e só em espaço do qual faz parte).
create policy push_own_select on public.push_subscriptions for select using (user_id = auth.uid());
create policy push_own_insert on public.push_subscriptions for insert
  with check (user_id = auth.uid() and public.member_level(workspace_id, 'telegram') >= 1);
create policy push_own_update on public.push_subscriptions for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy push_own_delete on public.push_subscriptions for delete using (user_id = auth.uid());

-- Segredo que o banco manda junto do aviso de venda para a função "push" (ela confere).
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'superflow_push_hook') then
    perform vault.create_secret(encode(gen_random_bytes(32), 'hex'), 'superflow_push_hook', 'Superflow · aviso de venda (push)');
  end if;
end $$;

/** Lê um segredo do cofre pelo nome. Só o servidor (service_role). */
create or replace function public.push_read_secret(_name text) returns text
language sql stable security definer set search_path = public, vault as $$
  select decrypted_secret from vault.decrypted_secrets where name = _name limit 1 $$;
revoke execute on function public.push_read_secret(text) from public, anon, authenticated;
grant execute on function public.push_read_secret(text) to service_role;

/** Guarda as chaves VAPID geradas pela função "push" na primeira vez. Só o servidor. */
create or replace function public.push_save_vapid(_value text) returns void
language plpgsql security definer set search_path = public, vault as $$
begin
  if exists (select 1 from vault.secrets where name = 'superflow_vapid') then return; end if;
  perform vault.create_secret(_value, 'superflow_vapid', 'Superflow · chaves VAPID (push)');
end $$;
revoke execute on function public.push_save_vapid(text) from public, anon, authenticated;
grant execute on function public.push_save_vapid(text) to service_role;

-- PIX pago (ou pago na conta de teste) → avisa a função "push", que manda a notificação.
create or replace function public.push_on_payment() returns trigger
language plpgsql security definer set search_path = public, vault as $$
begin
  if new.status in ('pago', 'teste') and old.status is distinct from new.status and old.status not in ('pago', 'teste') then
    perform net.http_post(
      url := 'https://jxzogffjeedimdvcliqp.supabase.co/functions/v1/push/venda',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret',
        (select decrypted_secret from vault.decrypted_secrets where name = 'superflow_push_hook' limit 1)),
      body := jsonb_build_object('payment_id', new.id));
  end if;
  return null;
end $$;
revoke execute on function public.push_on_payment() from public, anon, authenticated;
drop trigger if exists push_on_payment on public.payments;
create trigger push_on_payment after update of status on public.payments for each row execute function public.push_on_payment();
