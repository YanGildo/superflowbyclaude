-- Etiqueta interna do plano (só aparece no painel, nunca no Telegram). Ex.: "VIP2", "Grupo SP".
alter table public.offers add column if not exists tag text check (tag is null or char_length(tag) <= 40);
