-- Tipo de evento livre mandado por robô próprio (nome no meta). Separado: valor novo de enum só vale depois do commit.
alter type public.bot_event_type add value if not exists 'externo';
