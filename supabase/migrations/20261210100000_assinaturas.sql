-- Financeiro › Assinaturas: assinaturas (Claude, ElevenLabs, Telegram Premium, streaming…) são contas a pagar recorrentes
-- marcadas como assinatura. Assim entram sozinhas no fluxo de caixa e, ao pagar, viram lançamento (mesma regra das contas).
alter table public.payables add column if not exists is_subscription boolean not null default false;
alter table public.payables add column if not exists auto_pay boolean not null default false;
alter table public.payables add column if not exists link text check (link is null or length(link) <= 300);
create index if not exists payables_subscription_idx on public.payables (workspace_id) where is_subscription;

-- Ao pagar: igual antes, e a próxima cobrança leva junto "assinatura", "débito automático", link e observações.
create or replace function public.payables_on_pay()
 returns trigger language plpgsql set search_path = public as $$
declare rest numeric(14,2);
begin
  if new.status = 'pago' and old.status is distinct from 'pago' then
    new.paid_date := coalesce(new.paid_date, current_date);
    rest := new.amount - coalesce(new.paid_amount, 0);
    if rest > 0 then
      insert into public.transactions (workspace_id, business_id, type, amount, date, description, method,
                                       account_id, card_id, category_id, source_type, source_id)
      values (new.workspace_id, new.business_id, 'saida', rest, new.paid_date, new.title, new.method,
              new.account_id, new.card_id, new.category_id, 'payable', new.id)
      on conflict (source_type, source_id) do nothing;
    end if;
    if new.recurrence <> 'none' then
      insert into public.payables (workspace_id, business_id, title, category_id, amount, due_date,
                                   method, recurrence, card_id, account_id, is_subscription, auto_pay, link, notes)
      values (new.workspace_id, new.business_id, new.title, new.category_id, new.amount,
              (new.due_date + case new.recurrence when 'weekly' then interval '7 days'
                                                  when 'monthly' then interval '1 month'
                                                  else interval '1 year' end)::date,
              new.method, new.recurrence, new.card_id, new.account_id, new.is_subscription, new.auto_pay, new.link,
              case when new.is_subscription then new.notes end);
    end if;
  elsif old.status = 'pago' and new.status is distinct from 'pago' then
    delete from public.transactions where source_type = 'payable' and source_id = new.id;
    new.paid_date := null;
    if new.paid_amount >= new.amount then new.paid_amount := 0; end if;
    if new.recurrence <> 'none' then
      delete from public.payables x
       where x.workspace_id = new.workspace_id and x.title = new.title and x.paid_amount = 0
         and x.status in ('pendente', 'atrasado') and x.debt_id is null and x.id <> new.id
         and x.due_date = (new.due_date + case new.recurrence when 'weekly' then interval '7 days'
                                                              when 'monthly' then interval '1 month'
                                                              else interval '1 year' end)::date;
    end if;
  end if;
  return new;
end $$;

-- A cada 5 min: assinatura com débito automático vencida é dada como paga no dia do vencimento (vira lançamento e gera a próxima).
create or replace function public.job_mark_overdue()
 returns void language plpgsql security definer set search_path = public as $$
begin
  update public.payables set status = 'pago', paid_date = due_date
   where auto_pay and is_subscription and status in ('pendente', 'atrasado') and due_date <= current_date;
  update public.payables    set status = 'atrasado' where status = 'pendente' and due_date < current_date;
  update public.receivables set status = 'atrasado' where status = 'previsto' and expected_date < current_date;
  update public.payments    set status = 'expirado' where status = 'gerado' and expires_at < now();
end $$;
