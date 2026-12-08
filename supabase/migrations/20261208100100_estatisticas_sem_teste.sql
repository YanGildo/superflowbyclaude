-- PIX da conta de teste fora de todas as estatísticas (PIX gerados, pendentes, por etapa, números do quadro).
-- Vendas e receita já ficavam de fora (só contam status 'pago'; o teste fica 'teste').
-- Troca pontual no texto das funções atuais; cada troca precisa acontecer, senão a migração para.
do $$
declare
  f record;
  def text;
  novo text;
begin
  for f in select * from (values
    ('public.tg_summary(uuid,timestamptz)', 'from public.payments where workspace_id = _ws', 'from public.payments where not is_test and workspace_id = _ws'),
    ('public.tg_flow_stats(uuid,timestamptz)', 'where p.workspace_id = _ws and o.flow_id', 'where p.workspace_id = _ws and not p.is_test and o.flow_id'),
    ('public.tg_board_stats(uuid,integer)', 'and r.flow_id = _flow and r.handle', 'and r.flow_id = _flow and not p.is_test and r.handle'),
    ('public.tg_external_stats(uuid)', 'from payments where bot_id = _bot', 'from payments where not is_test and bot_id = _bot'),
    ('public.tg_lead_counts(uuid)', 'where p.lead_id = l.id and p.status = ''gerado''', 'where p.lead_id = l.id and not p.is_test and p.status = ''gerado''')
  ) as t(fn, de, para) loop
    def := pg_get_functiondef(f.fn::regprocedure);
    novo := replace(def, f.de, f.para);
    if novo = def then raise exception 'Não achei o trecho em %: %', f.fn, f.de; end if;
    execute novo;
  end loop;
end $$;
