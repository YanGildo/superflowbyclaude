# Telegram · Quadro e funil de vendas (contexto até 08/12/2026)

Resumo do que foi construído no módulo Telegram do Superflow v2, as decisões do Yan e onde cada coisa mora no código.
Serve de memória para as próximas sessões (Claude Code / graphify).

## Regras de trabalho (do Yan)

- Respostas em PT-BR, diretas e simples; nada de pop-up (UI em linha / painel lateral).
- Nunca mexer no Supabase do BearHunter. Nunca pedir nem imprimir credenciais.
- Token do bot e chaves de gateway só em variáveis de ambiente ou criptografados no banco. Nunca no código, nunca no front.
- Validar assinatura de webhook. Idempotência: o mesmo pagamento nunca libera acesso duas vezes.
- Nunca liberar acesso sem confirmação do gateway. "Já paguei"/"Verificar status" só consulta.
- Rotas do painel só para quem está logado.
- Sempre atualizar a página Integrações (`src/lib/integrations.ts`, texto "hoje") a cada mudança.
- VPS (DigitalOcean / a VPS dele): **não mexer sem confirmação**. Plano: depois do fluxo pronto, testar velocidade e comparar com o robô rodando também na VPS (mesmo banco).
- Quadro x formulário: **independentes**. Com "O robô segue este quadro" ligado, só o quadro manda mensagens; do formulário valem só PIX (textos), entrega/pagamento aprovado, renovação, canal de notificações e @ suporte.

## Infra

- Repo `YanGildo/superflowbyclaude` (público). Vercel publica o front a cada push na `main`.
- Supabase `jxzogffjeedimdvcliqp` (sa-east-1).
- Edge function `telegram`: o código fica em `supabase/functions/telegram/`; `scripts/build-edge.sh` gera `edge-dist/telegram.js`
  (esbuild; troca `npm:qrcode` por `globalThis.__SF_QR`). O deploy é um `index.ts` que importa o bundle do jsDelivr
  fixado no commit: `https://cdn.jsdelivr.net/gh/YanGildo/superflowbyclaude@<COMMIT>/edge-dist/telegram.js`.
- Cron chama a função a cada minuto (etapas, remarketing, posts, webhooks, apagadas, quadro, cache…).

## Fluxo principal: "Modelo · VIP1 Acervo + VIP2–5 + Combos"

- `bot_flows.id = ad66285c-3aa0-4a51-bf35-1aa6917e7983`, engine `quadro`, robô "Cuck & Swing VIP".
- 5 VIPs: Acervo (mensal/trimestral/vitalício 49,90) + BBC e Interracial (24,90), Glory Hole e Casa de Swing, Gangbang e Suruba,
  Dogging e Exibicionismo (19,90). Telas `tela0..tela4` (blocos de planos) com `vip_name`.
- Caminho: /start → Boas-vindas (menu de botões mi0..mi4 + combo) → tela da VIP →
  vitalício → **Order bump em combo** (`bump`) → PIX (`jv8bcy`) → entrega automática → **Upsell em pacote** (`js7r8b`) → PIX do upsell (`oknnww`).
- Mensal/trimestral do Acervo e os downsells vão direto ao PIX.
- Combo (`combo`) → PIX do combo (`pix`) → mesmo upsell em pacote (oferece só o que não foi marcado; levou os 5 = sem upsell).
- **Downsell único** que segue a VIP aberta: Espera 1 (`xhss39`, 45 min, "recomeçar a sequência") + 12 downsells (`dynamic: true`, 20%→40%),
  textos com `{VIP}`/`{vip}`/`{valor}`; saída "buy" → PIX `jv8bcy`.
- **Recuperação do PIX** nos 3 PIX (`rec_jv8bcy`, `rec_oknnww`, `rec_pix`): não pagou em 30 min → "teve algum problema?" + botão
  "🔄 Gerar novo código PIX" (mesmo valor: o carrinho do PIX é restaurado de `tg_board_runs.ctx`).
- Preço do upsell em pacote (fixo por quantidade que sobra): 1 = 14,90 · 2 = 24,90 · 3 = 32,90 · 4 = 39,90 · 5 = 49,90.
- Order bump: faixas contam o plano escolhido (2 = 15%, 3 = 20%, 4 = 25%, 5 = 30%).
- Pendências do Yan: ligar cada produto ao grupo do Telegram (sem isso a venda registra mas não libera), preencher @ suporte,
  deixar Downsell 1 e 2 genéricos (ainda citam mensal/trimestral), escolher canal de cache/notificações e importar mídias.

## Recursos do Quadro (front: `src/components/telegram/board/`, lib: `src/lib/tgBoard*.ts`)

- Blocos: start, message, plans, combo, delay, downsell, upsell, bump, pix. Paleta com presets (Menu de botões, Foto/vídeo,
  Suporte, Link, Voltar ao menu, Downsell do PIX gerado, **Order bump em combo**, **Recuperação do PIX**).
- Salvar manual (Ctrl+S) + histórico de versões (`tg_board_versions`, últimas 60) + **aviso de conflito** se o quadro mudou em outro lugar
  (`useBoardSave` compara o board salvo no servidor com o que foi aberto).
- Abas de quadros (abrir/fechar/reordenar), copiar/colar/arrastar peças entre blocos, etiquetas de plano, cópias independentes (ofertas clonadas).
- **Organizar** com 3 jeitos (cada clique troca): colunas, linhas por tipo, de cima para baixo (`src/lib/tgBoardLayout.ts`).
- **Prévia no celular** de cada bloco (olhinho 👁 no título; painel lateral "Editar / Prévia"; "ver como quem abriu" tal VIP) —
  `BlockPreview.tsx`, `src/lib/tgBlockPreview.ts`.
- **Mídia por VIP** (`media_for`: link da mídia → telas): "Todas" ou só algumas VIPs — `MediaTargets.tsx`; servidor: `focus.ts#mediaForFocus`.
- Bloco PIX mostra a mensagem passo a passo (QR, como pagar, copie o código, CTA, botões) e "Pagou → 🔓 entrega automática";
  textos editáveis no próprio bloco (mesmos de Fluxo › Pagamentos) via `tg_flow_merge_settings` (RPC que mescla chaves de `settings`).
- **Proteger tudo** (topo do quadro, `settings.protect_all`): não encaminha/salva/copia; o código do PIX continua copiável.
- **Menu ☰ de comandos** (`settings.commands`; padrão /start, /suporte, /status) — Quadro › Menu e Fluxo › Robôs; servidor `commands.ts`
  (`setMyCommands`; ação admin `set_commands`).

## Servidor (edge `supabase/functions/telegram/`)

- `board.ts`: motor do quadro (runPlans, runDynamicDownsell, runUpsellPack, runCombo/bump, runPix, delays com `restart`, fila `tg_board_runs`).
- `focus.ts`: VIP aberta por último (`tg_board_state.focus`), `{vip}`, vitalício da VIP, mídia por VIP.
- `pack.ts`: upsell em pacote (pula o que a pessoa já pagou — `payments.status = 'pago'`, `offer_id` + `extra_offer_ids`).
- `pix.ts`: PIX passo a passo (`pix_layout` passos/padrao/compacto; textos `pix_*`).
- `cache.ts`: canal de cache (envia mídias; status `cache_status` com total/faltam; botão "Importar as N mídias").
- `commands.ts`: menu de comandos, /suporte, /status (assinaturas ativas em `subscriptions`).
- `steps.ts` / `deliver.ts`: com engine `quadro`, etapas do formulário (downsell/upsell) não saem.
- Velocidade do /start: cache em memória (`cached`), chamadas em paralelo, registros em segundo plano (`later`); `bot_events` start com `meta.ms`.

## Outros

- API para robôs externos (`supabase/functions/bot-api`, POST /bot-api/ingest com chave `sf_…`).
- Fluxos importados da SharkBot: "Acervo VIP 2.0" e "Interracial e BBC".
- Transação de teste "Venda — VIP teste" (R$19,90) aguardando o Yan confirmar exclusão.
