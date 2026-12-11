# Segundo cérebro (fase 1)

Robô de Telegram só seu: 📝 Anotação, ✅ Tarefa, ⏰ Lembrete, 💸 Gasto, 📅 Agenda de hoje, 📋 Pendentes e resumo do dia (padrão 8h, horário de Brasília).

## Onde roda
Tudo no Supabase, sem servidor próprio:
- **Função `cerebro`** (`supabase/functions/cerebro`): recebe as mensagens do Telegram, as ações da tela e o agendador.
- **Agendador `cerebro-cron`** (pg_cron, a cada minuto): manda os lembretes na hora e o resumo diário.
- **Banco** (`supabase/migrations/20261208050000_segundo_cerebro.sql`): tabelas `brain_bots` e `brain_secrets`.
- **Token do bot**: fica no cofre do banco (Vault). Não vai para variável de ambiente, nem para o navegador, nem para o GitHub.

Banco, função e agendador já estão no ar desde 08/12/2026. A tela **Geral › Segundo cérebro** (`/cerebro`) é o que faltava.

## Como ligar (5 minutos)
1. Telegram → **@BotFather** → `/newbot` → escolha um nome → copie o token. Use um bot novo, só para isso.
2. Superflow → **Geral › Segundo cérebro** → aba **Ligar** → cole o token → **Salvar token**.
3. **Gerar link** → **Abrir no Telegram** → toque em **Iniciar**. A partir daí o robô só responde a você.
4. **Conferir agora** para ver se a conexão está certa.
5. Aba **Resumo diário** → escolha a hora e o negócio padrão → **Salvar** → **Mandar resumo agora** para testar.

## Atualizar a função (só se mudar o código)
```sh
npx supabase functions deploy cerebro --project-ref jxzogffjeedimdvcliqp --no-verify-jwt
```

## Fase 2 (não começou)
Texto livre e áudio com a API do Claude (modelo barato, limite de gasto por mês, confirmação antes de gravar).
