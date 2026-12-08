-- Mescla só algumas chaves (valor null = apaga a chave) na configuração do fluxo (sem apagar o quadro nem o resto).
-- security invoker: vale a mesma regra (RLS) de quem pode editar o fluxo.
create or replace function public.tg_flow_merge_settings(_flow uuid, _patch jsonb)
returns jsonb language sql security invoker set search_path = public as $$
  update bot_flows
     set settings = (coalesce(settings, '{}'::jsonb) || coalesce(_patch, '{}'::jsonb))
                    - coalesce((select array_agg(key) from jsonb_each(coalesce(_patch, '{}'::jsonb)) where value = 'null'::jsonb), '{}'::text[]),
         updated_at = now()
   where id = _flow
  returning settings;
$$;
revoke all on function public.tg_flow_merge_settings(uuid, jsonb) from public, anon;
grant execute on function public.tg_flow_merge_settings(uuid, jsonb) to authenticated;
