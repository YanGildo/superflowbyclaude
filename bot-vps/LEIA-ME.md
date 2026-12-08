# Robô do Telegram na VPS (DigitalOcean)

O mesmo código da função `telegram` do Supabase, rodando num servidor sempre ligado: sem partida a frio,
resposta mais rápida aos botões. Banco, painel, PIX, agendador (cron) e avisos dos gateways continuam no Supabase;
só as mensagens do Telegram passam a chegar na VPS. As mídias continuam saindo pelo grupo de cache (file_id),
então nada de mídia passa pela VPS.

## 1. Medir a memória ANTES
```sh
sh bot-vps/memoria.sh antes
```

## 2. Ligar o robô
Precisa: Docker na VPS, um domínio apontando para o IP da VPS (registro A, ex.: `bot.seudominio.com`)
e as portas 80/443 livres.
```sh
git clone https://github.com/YanGildo/superflowbyclaude.git && cd superflowbyclaude
cp bot-vps/.env.example bot-vps/.env    # preencha (chaves em Supabase › Settings › API). Nunca faça commit dele.
docker compose -f bot-vps/docker-compose.yml --env-file bot-vps/.env up -d --build
curl -X POST https://bot.seudominio.com/telegram/tg/teste   # deve responder (404/401), sinal de que HTTPS está ok
```

## 3. Medir DEPOIS
```sh
sh bot-vps/memoria.sh depois    # mostra quanto o robô passou a usar
```
O limite do container é 256 MB (`ROBO_MEMORIA` no .env).

## 4. Virar o webhook para a VPS
No Supabase › Edge Functions › Secrets: `TG_WEBHOOK_BASE = https://bot.seudominio.com`.
Depois, no Superflow › Telegram › robô › **Reconectar**. Pronto: o Telegram passa a chamar a VPS.

**Voltar para o Supabase:** apague o secret `TG_WEBHOOK_BASE` e clique em Reconectar de novo.

## Atualizar o robô
```sh
git pull && docker compose -f bot-vps/docker-compose.yml --env-file bot-vps/.env up -d --build
```
