-- Tipo de evento novo para os números do quadro (precisa vir antes, numa migração própria).
alter type public.bot_event_type add value if not exists 'quadro';
