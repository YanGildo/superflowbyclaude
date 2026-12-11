# Segundo cérebro · robô de Telegram só do Yan (contexto até 08/12/2026)

Robô pessoal, separado do robô de vendas. Só responde à conta do Telegram ligada pelo código do painel.
Tela: **Geral › Segundo cérebro** (`/cerebro`).

## Fase 1 (pronta): só botões, sem IA

- Teclado fixo: 📝 Anotação · ✅ Tarefa · ⏰ Lembrete · 💸 Gasto · 📅 Agenda de hoje · 📋 Pendentes. Comandos: /start, /agenda, /pendentes, /cancelar.
- 📝 → `user_notes` (page `telegram`; aparece em Notas rápidas).
- ✅ → `tasks` (Hoje = `due_date` + `my_day_date`; Amanhã; Sem data).
- ⏰ → `tasks` com `reminder_at` (tag `lembrete`). Entende `14:30`, `18h`, `amanhã 9h`, `sexta 10h`, `25/12 9h`, `em 20 min` (`parse.ts`).
  O agendador manda na hora com ✅ Feito / +1 h / Amanhã 9h. **Lembretes criados no painel (Tarefas) também chegam.**
- 💸 → `transactions` (saída, paga, hoje; categoria pelos botões, mais usadas primeiro; `use_type` pessoal ou negócio).
- Toda confirmação tem ↩️ Desfazer (nota apaga; tarefa/gasto vão para a lixeira via `deleted_at`).
- 📅 Agenda: `appointments` de hoje, lembretes de hoje, tarefas do dia, contas a pagar que vencem hoje.
- 📋 Pendentes: atrasadas, hoje e sem prazo (até 15, botão ✅ n) + contas vencidas.
- Resumo diário na hora escolhida (padrão 8h, fuso de São Paulo): agenda + pendentes + gastos de ontem.

## Onde mora

- Banco: `supabase/migrations/20261208050000_segundo_cerebro.sql`
  - `brain_bots` (1 por usuário, espaço privado; RLS só leitura do próprio registro), `brain_secrets` (segredo do webhook, só servidor).
  - RPCs: `brain_setup`, `brain_store_token` (Vault), `brain_link_code` (código 15 min), `brain_settings`, `brain_unlink`.
  - pg_cron `cerebro-cron` a cada minuto (mesma senha do cofre `telegram_cron`, conferida por `tg_cron_secret`).
- Edge function `supabase/functions/cerebro/` (publicada direto, `verify_jwt = false`; não usa o bundle do jsDelivr):
  `index.ts` rotas · `bot.ts` webhook e botões · `save.ts` gravações · `views.ts` agenda/pendentes/resumo · `parse.ts` valor e data ·
  `cron.ts` lembretes e resumo · `admin.ts` painel (save_token, link, status, test_summary, reset_webhook) · `db.ts`.
- Front: `src/pages/Cerebro.tsx`, `src/components/cerebro/`, `src/hooks/useBrain.ts`, item em `src/lib/nav.ts`, `BUILT` no `App.tsx`,
  `BrainBot` em `types.ts`, entrada em `src/lib/integrations.ts`.

## Segurança

- Token só no Vault (nunca no código/front). Webhook confere `x-telegram-bot-api-secret-token`.
- Só a conta ligada é atendida (`tg_user_id` + `chat_id`); o resto é ignorado em silêncio. Novo código desliga a conta anterior.
- Idempotência: `last_update_id` (o mesmo update do Telegram nunca é tratado duas vezes); lembrete marca `reminder_sent_at` antes de enviar; resumo marca `last_summary_on` antes de enviar.
- O robô não aceita token de um bot que já é robô de vendas.

## Fase 2 (planejada): texto livre e áudio com a API do Claude

- Áudio → transcrição → texto. Texto livre → Claude (modelo barato, ex.: Haiku) com ferramentas: criar nota/tarefa/lembrete/gasto,
  consultar agenda, pendentes, gastos por período/categoria, buscar nas notas.
- Chave da API do Claude no Vault. Limite de gasto por mês (contador de tokens/custo por dia/mês no banco; passou do limite → volta para só botões e avisa).
- Confirmar antes de gravar ("💸 R$ 40 · mercado · Alimentação — Salvar?"). Botões da fase 1 continuam.
- Decidir com o Yan: serviço de transcrição, teto mensal em R$ e se perguntas podem olhar dados das equipes ou só do espaço privado.
