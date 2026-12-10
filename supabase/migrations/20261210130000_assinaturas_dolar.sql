-- Assinaturas em dólar: guarda o valor em US$ e a cotação; "amount" continua em reais (entra no fluxo de caixa e nos lançamentos).
alter table public.payables add column if not exists currency text not null default 'BRL' check (currency in ('BRL','USD'));
alter table public.payables add column if not exists amount_foreign numeric(14,2);
alter table public.payables add column if not exists fx_rate numeric(10,4);

-- A próxima cobrança leva junto a moeda, o valor em US$ e a cotação.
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
                                   method, recurrence, card_id, account_id, is_subscription, auto_pay, link, notes,
                                   currency, amount_foreign, fx_rate)
      values (new.workspace_id, new.business_id, new.title, new.category_id, new.amount,
              (new.due_date + case new.recurrence when 'weekly' then interval '7 days'
                                                  when 'monthly' then interval '1 month'
                                                  else interval '1 year' end)::date,
              new.method, new.recurrence, new.card_id, new.account_id, new.is_subscription, new.auto_pay, new.link,
              case when new.is_subscription then new.notes end, new.currency, new.amount_foreign, new.fx_rate);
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

