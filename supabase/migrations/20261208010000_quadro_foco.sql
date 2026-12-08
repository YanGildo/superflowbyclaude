-- Quadro: qual VIP/tela a pessoa abriu por último (para o downsell que segue a VIP escolhida).
-- Fica numa coluna própria para não ser apagado quando o "carrinho" (ctx) é trocado.
alter table public.tg_board_state add column if not exists focus jsonb;
