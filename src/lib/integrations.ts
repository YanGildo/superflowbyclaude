// Tela de Integrações: guia visual do que está ligado, do que falta configurar e do que vem depois.
// ATUALIZE este arquivo sempre que uma integração mudar de estado ou surgir uma pendência nova.

export type IntegrationStatus = "ativo" | "configurar" | "opcional" | "em_breve" | "pausado";

export const STATUS_INFO: Record<IntegrationStatus, { label: string; tone: string }> = {
  ativo: { label: "Ativo", tone: "bg-success/10 text-success" },
  configurar: { label: "Falta configurar", tone: "bg-warning/15 text-warning" },
  opcional: { label: "Opcional", tone: "bg-muted text-muted-foreground" },
  em_breve: { label: "Em breve", tone: "bg-info/10 text-info" },
  pausado: { label: "Pausado", tone: "bg-muted text-muted-foreground" },
};

export interface Integration {
  id: string; name: string; status: IntegrationStatus; what: string;
  /** O que já funciona hoje sem ela. */
  today?: string;
  /** Onde aparece no Superflow. */
  where: { label: string; to: string }[];
  /** Passos para ligar (quando depende de você). */
  steps?: string[];
}

export const INTEGRATIONS: Integration[] = [
  {
    id: "supabase", name: "Supabase (banco e login)", status: "ativo",
    what: "Guarda todos os dados, o login e as rotinas automáticas (contas atrasadas, lixeira, varreduras da Central).",
    where: [{ label: "Todo o sistema", to: "/" }],
  },
  {
    id: "equipes", name: "Equipes e permissões", status: "ativo",
    what: "Espaços de equipe separados do seu Superflow privado, convite por link ou e-mail, permissão por módulo (nenhum/ver/editar/gerenciar) e por item, histórico e atualização em tempo real. Tudo garantido no banco.",
    where: [{ label: "Equipe", to: "/equipe" }, { label: "Botão Acesso em projetos, planos, tarefas e scripts", to: "/projetos" }],
  },
  {
    id: "conteudo", name: "Conteúdo · chat Social Media do Claude", status: "ativo",
    what: "O Superflow organiza pauta, peças, calendário, ganchos e métricas. Quem escreve é o Claude, no chat Social Media com as skills minha-voz, producao-conteudo e kit-prompts-conteudo: em cada etapa, o botão Copiar pedido leva o texto pronto. Nada é publicado automaticamente.",
    where: [{ label: "Conteúdo · Central", to: "/marketing/conteudo" }],
  },
  {
    id: "site-leads", name: "Site rgmarketingbr.com → Superflow (formulários)", status: "ativo",
    what: "Cada formulário do site (rgmarketingbr.com/diagnostico, /diagnostico-2...) é editado em Formulários: perguntas, textos, botão final e WhatsApp. Cada resposta vira contato e oportunidade no funil escolhido, e quem desiste no meio também fica salvo.",
    today: "Campanha A (vídeos) vai direto para o WhatsApp: cadastre o lead em Novo lead com o código do anúncio (A1, A2, A3, E1).",
    where: [{ label: "CRM Agência · Formulários", to: "/formularios" }, { label: "Marketing · Site (domínios e páginas)", to: "/site" }, { label: "Comercial · funis das campanhas", to: "/comercial" }],
  },
  {
    id: "tiktok-shop", name: "TikTok Shop (afiliado/criador)", status: "em_breve",
    what: "Módulo Pessoal → TikTok Shop: meta do mês, quanto fazer por dia, fila de vídeos, produtos e diário. Hoje os números são lançados à mão (1 minuto por dia).",
    today: "Manual. Puxar vendas e comissão sozinho exige a API de afiliados do TikTok Shop (aprovação de app) ou uma ferramenta paga como Kalodata/FastMoss; fica para quando o volume justificar.",
    where: [{ label: "Pessoal · TikTok Shop", to: "/pessoal/tiktok-shop" }],
  },
  {
    id: "veiculos-financeiro", name: "Veículos → Financeiro", status: "ativo",
    what: "Cada gasto registrado em Pessoal → Veículos (oficina, peças, combustível, IPVA) vira uma saída no Financeiro na categoria Veículo. Editar ou excluir o registro atualiza o lançamento.",
    today: "Automático, dentro do Superflow. Dá para desligar por registro.",
    where: [{ label: "Pessoal · Veículos", to: "/pessoal/veiculos" }, { label: "Financeiro · Lançamentos", to: "/financeiro/lancamentos" }],
  },
  {
    id: "meta-leads-csv", name: "Leads do Meta (Formulário instantâneo) por CSV", status: "ativo",
    what: "Em cada campanha do Comercial: Importar leads (CSV). Lê o arquivo da Central de Leads do Meta (UTF-16 com TAB) ou qualquer planilha, reconhece nome/telefone/e-mail/dados do anúncio, guarda as perguntas como Respostas do formulário, evita duplicados (ID do lead, telefone, e-mail) e define a temperatura pelas regras da campanha. Também dá para criar, renomear e arquivar campanhas.",
    today: "Manual: baixar o CSV no Meta (Central de Leads ou Gerenciador → Formulários) e importar. Serve também para recuperar leads antigos.",
    where: [{ label: "Comercial · Pipeline → Importar leads (CSV)", to: "/comercial" }],
  },
  {
    id: "meta-leads-auto", name: "Leads do Meta automáticos (webhook)", status: "configurar",
    what: "Cada lead do Formulário instantâneo cai sozinho na campanha ligada (com respostas, temperatura e sem duplicar). A função meta-leads já está no ar; a Campanha C já está ligada ao formulário v3 de Novembro.",
    today: "Importar o CSV do Meta na campanha.",
    where: [{ label: "Campanha → ⋯ → Leads do Meta automáticos", to: "/comercial" }],
    steps: [
      "developers.facebook.com → criar app (tipo Empresa) e adicionar o produto Webhooks",
      "Webhooks → Page → assinar o campo leadgen com a URL https://jxzogffjeedimdvcliqp.supabase.co/functions/v1/meta-leads e um token de verificação que você inventar",
      "Gerar um token de página de longa duração com leads_retrieval e pages_manage_metadata (página da Samantha)",
      "Supabase → Edge Functions → Secrets: META_VERIFY_TOKEN, META_PAGE_TOKEN e META_APP_SECRET",
      "Inscrever o app na página (subscribed_apps) e testar no Lead Ads Testing Tool",
    ],
  },
  {
    id: "zernio", name: "Zernio (agendar e medir posts)", status: "em_breve",
    what: "Agendar em várias redes, ler comentários e puxar métricas sozinho, no lugar da entrada manual da Análise. 2 contas grátis, depois US$ 6/conta/mês. Automação de comentário pro direct também passa por ela (ou ManyChat).",
    where: [{ label: "Conteúdo · Análise", to: "/marketing/conteudo?aba=analise" }],
  },
  {
    id: "motor", name: "Motor de prospecção (Google Maps Scraper)", status: "configurar",
    what: "Busca empresas no Google Maps sem Apify e sem chave de API. Roda no seu PC com o Docker aberto.",
    where: [{ label: "Prospecção → Buscar leads", to: "/prospeccao?aba=buscar" }, { label: "Configurações do motor", to: "/prospeccao?aba=config" }],
    steps: ["Docker Desktop aberto", "Na pasta motor-prospeccao: copy .env.example .env, trocar a MOTOR_SENHA", "docker compose up -d", "Prospecção → Configurações → endereço http://localhost:8090 + senha → Testar → Salvar"],
  },
  {
    id: "enrich", name: "Enriquecimento de prospects", status: "ativo",
    what: "Visita o site de cada empresa: e-mails, redes sociais, pixels de anúncio, verificação de e-mail e nota de intenção. Roda no Supabase.",
    where: [{ label: "Prospecção → Lista → Enriquecer", to: "/prospeccao?aba=lista" }],
  },
  {
    id: "assistente", name: "Varreduras da Central do dia", status: "ativo",
    what: "Três vezes por dia o sistema prepara rascunhos de follow-up e de proposta parada e guarda o resumo do dia.",
    where: [{ label: "Hoje · Central do dia", to: "/hoje" }, { label: "Regras do assistente", to: "/configuracoes?aba=assistente" }],
  },
  {
    id: "osm", name: "OpenStreetMap", status: "ativo",
    what: "Mapa da prospecção e localização das cidades nas buscas. Grátis, sem chave.",
    where: [{ label: "Prospecção → Mapa", to: "/prospeccao?aba=mapa" }],
  },
  {
    id: "apify", name: "Apify", status: "opcional",
    what: "Alternativa paga ao motor próprio para buscar no Google Maps.",
    today: "O motor próprio faz o mesmo de graça.",
    where: [{ label: "Prospecção → Configurações", to: "/prospeccao?aba=config" }],
    steps: ["Supabase → Edge Functions → Secrets → APIFY_TOKEN", "Prospecção → Configurações → Buscar com: Apify"],
  },
  {
    id: "gcal", name: "Google Agenda", status: "em_breve",
    what: "Puxar e criar compromissos reais na Agenda da Central do dia.",
    today: "A Agenda da Central já funciona com compromissos cadastrados no Superflow.",
    where: [{ label: "Hoje · Agenda", to: "/hoje#agenda" }],
  },
  {
    id: "gmail", name: "Gmail", status: "em_breve",
    what: "Ler e-mails que precisam de você e deixar o rascunho de resposta pronto no Gmail (nunca envia sozinho).",
    today: "Rascunhos de WhatsApp para follow-up e proposta parada.",
    where: [{ label: "Hoje · Precisa de mim / Rascunhos", to: "/hoje" }],
  },
  {
    id: "whatsapp", name: "WhatsApp (API oficial)", status: "em_breve",
    what: "Enviar e receber mensagens de verdade dentro do Superflow, depois da sua aprovação.",
    today: "WhatsApp simulado no CRM e rascunhos que abrem o seu WhatsApp com o texto pronto.",
    where: [{ label: "WhatsApp", to: "/whatsapp" }, { label: "Rascunhos da Central", to: "/hoje" }],
  },
  {
    id: "ads", name: "Meta Ads · Google Ads · Google Analytics", status: "em_breve",
    what: "Puxar investimento, cliques, leads e vendas das campanhas automaticamente.",
    today: "Importar o relatório em CSV (Gerenciador de Anúncios, Google Ads, TikTok) por campanha, conjunto ou anúncio, com ou sem quebra por dia: importar de novo não duplica, e o CPL real por conjunto usa os leads do CRM.",
    where: [{ label: "Dashboard de Campanhas → Campanhas, conjuntos e anúncios", to: "/marketing/campanhas-dashboard?aba=anuncios" }],
  },
  {
    id: "openfinance", name: "Open Finance (bancos e investimentos)", status: "em_breve",
    what: "Puxar saldos das contas e valores dos investimentos sozinho, sem digitar.",
    today: "Importar extrato (PDF do Nubank, CSV ou OFX de qualquer banco) em Lançamentos: só acrescenta o que é novo. Bens e investimentos têm o valor atualizado à mão em Carteira → Patrimônio. Assinaturas (IA, ferramentas, streaming) ficam em Financeiro → Assinaturas: com débito automático, cada cobrança vira lançamento sozinha no vencimento.",
    where: [{ label: "Lançamentos → Importar extrato", to: "/financeiro/lancamentos" }, { label: "Assinaturas", to: "/financeiro/assinaturas" }, { label: "Fluxo de caixa", to: "/financeiro/fluxo-de-caixa" }, { label: "Patrimônio", to: "/financeiro/carteira?aba=patrimonio" }],
  },
  {
    id: "notify", name: "Avisos de lead novo por e-mail (Resend)", status: "configurar",
    what: "Cada lead novo numa campanha com aviso ligado gera um e-mail com nome, WhatsApp, temperatura e respostas. A fila e o envio a cada 2 minutos já estão prontos; a Campanha C já avisa o seu e-mail.",
    today: "Os avisos ficam na fila (Campanha → ⋯ → Avisos de lead novo) até a chave do Resend existir. O mascote no menu continua avisando dentro do Superflow.",
    where: [{ label: "Campanha → ⋯ → Avisos de lead novo", to: "/comercial" }],
    steps: [
      "resend.com → criar conta (grátis até 3.000 e-mails/mês) e gerar uma API key",
      "Para enviar de um e-mail seu (ex.: avisos@rgmarketing...), verificar o domínio no Resend (DNS); sem isso, só envia para o e-mail da sua conta Resend",
      "Supabase → Edge Functions → Secrets: RESEND_API_KEY e, se verificou o domínio, RESEND_FROM = \"Superflow <avisos@seudominio>\"",
      "Notificação no celular (push) fica para uma próxima etapa",
    ],
  },
  {
    id: "push", name: "Notificação push de venda (app na tela inicial)", status: "ativo",
    what: "Cada PIX pago nos robôs chega no celular como “💰 Venda aprovada · valor”, com o ícone do Superflow (como na SharkBot).",
    today: "Pronto. No iPhone: abra o Superflow pelo ícone da tela inicial → Telegram › Financeiro → Ligar neste aparelho → Enviar teste. Chaves no cofre do banco; vendas da conta de teste chegam como “🧪 Venda de teste”.",
    where: [{ label: "Telegram › Financeiro", to: "/telegram/financeiro" }],
  },
  {
    id: "ia", name: "IA via conector (MCP)", status: "em_breve",
    what: "Usar o Claude com o seu login para escrever rascunhos, resumir o dia e operar o sistema, com permissão por aba.",
    today: "Resumo do dia e rascunhos montados por regras e modelos, sem IA.",
    where: [{ label: "Central do dia", to: "/hoje" }],
  },
  {
    id: "cerebro", name: "Segundo cérebro · robô de Telegram só seu", status: "configurar",
    what: "Robô separado do de vendas, que só responde à sua conta: 📝 Anotação (Notas rápidas), ✅ Tarefa (hoje/amanhã/sem data), ⏰ Lembrete (avisa na hora com Feito/+1 h/Amanhã 9h), 💸 Gasto (valor + categoria → Lançamentos), 📅 Agenda de hoje e 📋 Pendentes (marcar como feita pelo botão). Resumo diário na hora que você escolher (padrão 8h). Token no cofre do banco; webhook com segredo; cada mensagem do Telegram é tratada uma vez só.",
    today: "Fase 1 pronta (só botões, sem IA). Lembretes criados em Tarefas no painel também chegam no Telegram. Falta você criar o bot no @BotFather e ligar à sua conta. Fase 2 (texto livre e áudio com a API do Claude, modelo barato e limite de gasto) ainda não começou.",
    where: [{ label: "Geral · Segundo cérebro", to: "/cerebro" }],
    steps: [
      "Telegram → @BotFather → /newbot (bot novo, só para isso) → copie o token",
      "Superflow → Segundo cérebro → Colar token",
      "Gerar link → abrir no Telegram → Iniciar (o robô passa a atender só essa conta)",
      "Escolher a hora do resumo e o negócio padrão → Salvar → Mandar resumo agora para testar",
    ],
  },
  {
    id: "telegram", name: "Telegram · vendas com PIX (NXGate, PushinPay, SyncPay, WiinPay)", status: "configurar",
    what: "Robô de vendas: /start mostra as ofertas, gera o PIX (copia e cola + QR) no gateway (NXGate, PushinPay, SyncPay ou WiinPay; se um falhar, usa o próximo), confere o pagamento direto no gateway e manda um convite de uso único (1 pessoa, 24 h) para cada grupo/canal da oferta. A venda entra no Financeiro. Token e chaves ficam no cofre do banco (Vault).",
    today: "Pronto: Dashboard com atividade ao vivo, Pendências, Financeiro (todas as gateways), Clientes com conversa, Fluxos (boas-vindas com mídia, planos, mensagens do PIX (passo a passo igual à SharkBot: QR, como pagar, código para copiar, botões Verificar status / Copiar código / Problemas com o PIX → suporte; editável em Pagamentos e no próprio bloco PIX do quadro), upsell em pacote (vários VIPs de uma vez, pula o que a pessoa já tem, preço pela quantidade), botão Organizar com 3 jeitos (colunas, linhas por tipo, de cima para baixo), downsell que segue a VIP que a pessoa abriu (um texto só com {vip}; preço do vitalício daquela VIP) e espera que recomeça a sequência, aviso ao salvar se o quadro foi mudado em outra aba, prévia no celular de cada bloco (olhinho no bloco; dá para ver como quem abriu cada VIP), mídia só para algumas VIPs, canal de cache mostra quantas mídias faltam e importa tudo com um clique, recuperação do PIX (gerou e não pagou → oferece código novo no mesmo valor), entrega automática mostrada dentro do bloco PIX, aviso nas abas do formulário quando o robô segue o quadro (as etapas do formulário deixam de sair), order bump em forma de combo (entre o plano e o PIX: marca outros grupos com desconto; o plano escolhido entra no preço), order bump depois do downsell (o plano do downsell mantém o preço com desconto; o desconto do combo vale só nos grupos novos), menu de comandos do robô (☰: /start, /suporte, /status com os acessos da pessoa; editável no Quadro › Menu e em Fluxo › Robôs), “Proteger tudo” no quadro (ninguém encaminha, salva ou copia; o código do PIX continua copiável), avisos de renovação com desconto e remoção automática de quem venceu). Faltam o token do bot, as chaves da NXGate e o bot como admin nos grupos. Também pronto: upsell, downsell, order bump, prévias que somem e packs avulsos (Fluxos); Remarketing; Meus grupos (posts agendados, fixar, boas-vindas); Gateways com troca automática (NXGate, PushinPay; SyncPay e WiinPay em beta); robô em modo “Só registro” (não tira o robô da SharkBot); Trackeamento (links rastreados, Meta API de Conversões, TikTok Events API e UTMify, todos pelo servidor); Webhooks de saída assinados; Bio link; Quadro de fluxos (monta o robô num quadro aberto com blocos de mensagem, planos, order bump, PIX pago/não pago, upsell, downsell e espera, com modelo pronto e números em cada bloco: pessoas, toques por botão, PIX gerados, pagos e receita, por período; blocos com a cara do Telegram (mídia, texto formatado, botões coloridos), texto editável no próprio bloco, largura ajustável, quadro claro/escuro, menu do botão direito, desfazer/refazer, confirmação ao apagar, planos e produtos criados sem sair do quadro, botão de cada plano personalizado, mídia em álbum ou soltas, texto acima/abaixo, spoiler, proteger e montar o quadro a partir do fluxo de formulário; bloco “Monte seu combo” (a pessoa marca vários grupos e o desconto cresce com a quantidade), copiar e colar blocos entre fluxos (Ctrl+C/Ctrl+V), organizar automático, seleção por arrasto, emojis em todos os textos e renomear o fluxo na aba); remover robô (devolve o robô e mantém fluxos e pagamentos); avisos de erro do robô num grupo seu; cor dos botões; oferta para fora do Brasil (idioma, moeda e link de pagamento); order bump também no upsell e no downsell; editor de fluxo estilo SharkBot (números de leads, VIPs e receita, conversão por etapa e por plano, prévia do Telegram ao vivo, canal de notificações (registro completo de cada venda: cliente, plano, desconto, tempo de conversão, transação, gateway e campanha do dia) que também serve de grupo de cache das mídias (envio automático, vídeos até 50 MB, chegam na hora no primeiro lead), vários robôs no mesmo fluxo, botão de suporte, apagar boas-vindas depois de X horas, preço único por cliente e cache de mídia; mídias grandes com play, prévia que dá para esconder, botão de chamada e mensagem secundária, entrega padrão e por plano, order bump de planos e de packs, PIX padrão ou compacto, confirmar antes do PIX, prova social, apagar upsell/downsell depois de um tempo, mídia na renovação, top assinantes e toques por plano); segurança (limite de acessos por minuto, CORS restrito, erros sem detalhes internos, uploads só de imagem/vídeo/áudio, CSP, trocar senha e sair de todos os aparelhos em Configurações › Perfil). Faltam as chaves que você cola nas telas. Próximas fases: análises, perfil (2FA e sessões), widget de vendas, ferramentas de mídia. Robô próprio: robôs feitos fora do Superflow mandam leads, cliques, vendas e eventos por uma chave de integração (POST /bot-api/ingest); o cartão do robô mostra só o que ele manda. Combo (monte o seu) agora também na aba Planos do formulário, com desconto em % ou valor fechado por quantidade, igual ao bloco do Quadro. /start mais rápido: robô, token, fluxo, planos e etapas ficam na memória por alguns segundos e os registros rodam depois da resposta (o tempo de cada /start fica salvo para conferir). Mídias novas vão na hora para o canal de notificações e cache ao salvar. Menu de botões no /start (Boas-vindas › Menu de botões): botões só com o nome do VIP, sem preço; cada um abre a tela dele com criativo, copy, os planos (aí sim com preço), o combo e um Voltar. Downsell com abas Geral e PIX gerado: a sequência do PIX gerado conta a partir do PIX não pago e substitui o downsell geral dessa pessoa. Quadro com mais blocos prontos na lateral: menu de botões, foto ou vídeo, suporte, link/canal, voltar ao menu e downsell do PIX gerado. No Quadro, cada peça de um bloco (botão, plano, texto, foto/vídeo) é independente: clique para copiar, duplicar ou apagar; Ctrl+C / Ctrl+V cola dentro de outro bloco (até em outra aba); arrastar leva para outro bloco com a seta junto (segurar Ctrl copia). Qualquer bloco de mensagem pode misturar botões e planos. Planos com etiqueta interna (ex.: VIP2), que só aparece no painel e no Quadro, para diferenciar planos com o mesmo nome; no bloco do Quadro aparecem só os planos daquele bloco, com o que cada um libera. Quadro salva só no botão Salvar (ou Ctrl+S), avisa antes de trocar/fechar aba ou sair com alteração não salva, e guarda as 60 últimas versões de cada fluxo (voltar a uma versão ou abrir como fluxo novo, com planos próprios). Abas: fechar, reordenar arrastando e Abrir (fluxo existente ou novo). Setas espaçadas umas das outras e destaque azul na seta escolhida e nas do bloco escolhido. Modo de teste: em Clientes, a sua conta vira “conta de teste” (PIX de mentira aprovado no Verificar status, entrega liberada sempre, nada conta em vendas, eventos ou webhooks; no ☰ do robô, /proxima pula a espera e /recomecar zera o teste). ▶ em cada bloco do Quadro manda aquele bloco para a conta de teste no Telegram. Prévia no celular agora mostra as faixas de desconto do combo e do order bump, os itens ⬜ e a lista de planos com preço riscado, igual ao robô. Prévia e conversa do cliente com cara de Telegram (balões com rabinho, hora e ✓✓, fundo e teclado do app). Robô pronto para rodar na VPS (pasta bot-vps: Docker + HTTPS + medidor de memória antes/depois); liga trocando o webhook pelo secret TG_WEBHOOK_BASE. Entrega: aviso de que cada link é único (sem prazo; depois de usado expira; perdeu = nova compra); na conta de teste, plano sem grupo ligado ganha link de mentira com o nome dele. Order bump com upgrade: plano com a mesma etiqueta do escolhido (ex.: Acervo mensal → vitalício) aparece como \"⬆️ Upgrade · +diferença\", substitui o plano (cobra um só) e ganha uma observação automática no texto. Upsell e order bump só oferecem o que a pessoa ainda não tem, comparando também pela etiqueta (cópias do mesmo grupo) e só contando o que ainda vale (mensal/trimestral vencido volta a ser oferecido); se já tem tudo, o fluxo termina na entrega. Velocidade: webhook fixo em São Paulo (junto do banco; antes rodava em Frankfurt) e fluxo/planos guardados na memória do robô, atualizados em segundo plano depois de mudar o Quadro. Cobrança de teste (cartão do robô): PIX de verdade de R$ 1 a R$ 50 para a conta de teste, sem plano nem entrega; ao pagar, conta como venda (\"🧪 Cobrança de teste\"), avisa no grupo de notificações e não dispara pixel/UTMify. Aviso de venda mostra o VIP comprado logo abaixo de \"Pagamento Aprovado\"; depois da meia-noite (Brasília) o robô manda no grupo de notificações o resumo do dia anterior: pessoas por VIP, vendas e faturamento.",
    where: [{ label: "Dashboard", to: "/telegram" }, { label: "Pendências", to: "/telegram/pendencias" }, { label: "Quadro de fluxos", to: "/telegram/quadro" }, { label: "Fluxos", to: "/telegram/fluxos" }, { label: "Meus robôs", to: "/telegram/robos" }, { label: "Gateways", to: "/telegram/gateways" }, { label: "Trackeamento", to: "/telegram/rastreamento" }, { label: "Webhooks", to: "/telegram/webhooks" }, { label: "Bio link", to: "/telegram/biolink" }],
    steps: [
      "Telegram → @BotFather → /newbot (bot novo, só para vendas) → copie o token",
      "Superflow → Meus robôs → Novo robô → colar o token do BotFather (o Superflow confere, pega o nome e o @ e liga o robô sozinho)",
      "Robô feito por você fora do Superflow: Meus robôs → Novo robô → \"Robô próprio\" (token opcional) → Gerar chave de integração → o seu código manda leads, cliques, vendas e eventos para o endereço mostrado no cartão (chave só nas variáveis de ambiente do seu robô)",
      "Painel da NXGate → API → copie a chave de API e o Segredo de assinatura (HMAC) → Superflow → Gateways → Colar chaves → Testar chave",
      "No grupo/canal VIP: adicionar o bot como administrador com \"Convidar usuários via link\" e \"Banir usuários\"",
      "Fluxos → Criar fluxo → Robôs (ligar o robô) → Boas-vindas → Planos (preço, prazo, grupos) → Assinatura (avisos e desconto)",
      "(Recomendado) Crie um canal só seu, coloque o robô como admin com \"Publicar mensagens\" e escolha-o em Fluxo › Bots › Canal de notificações (avisos de venda + cache das mídias)",
      "No Telegram, mande /start ao bot e faça um teste de R$ 1",
      "(Opcional) SyncPay: Gateways → Novo gateway → SyncPay → colar Client ID e Client Secret → Testar (se der erro de IP, pedir à SyncPay para liberar). Use as setas para escolher a ordem",
      "(Opcional) Trackeamento → Pixels e UTMify → Novo perfil → IDs dos pixels → Colar tokens (Meta API de Conversões, TikTok Events API, UTMify) → marcar os fluxos",
      "(Opcional) Trackeamento → Links rastreados → um link por anúncio; use o link /r/... nos anúncios",
    ],
  },
];

export interface PendingItem {
  id: string; title: string; why: string; steps: string[]; optional?: boolean;
  /** Feito automaticamente pelo sistema (não precisa marcar). */
  auto?: "motor";
}

/** O que depende de você para o Superflow ficar 100% online. */
export const PENDING: PendingItem[] = [
  {
    id: "backup", title: "Ligar o backup semanal do banco", why: "O GitHub tira uma cópia do banco toda segunda (criptografada com uma senha sua) e guarda por 90 dias. O plano grátis do Supabase não guarda cópias.",
    steps: ["Supabase → botão Connect (topo) → aba \"Session pooler\" → copiar a URI e trocar [YOUR-PASSWORD] pela senha do banco (se não lembrar: Project Settings → Database → Reset database password)",
      "GitHub → repositório superflowbyclaude → Settings → Secrets and variables → Actions → New repository secret: nome SUPABASE_DB_URL, valor = a URI",
      "Outro secret: nome BACKUP_PASSPHRASE, valor = uma senha longa só sua (anote num lugar seguro: sem ela o backup não abre)",
      "Actions → Backup do banco → Run workflow (para testar agora)"],
  },
  {
    id: "vercel", title: "Publicar o Superflow na Vercel", why: "Para abrir o sistema de qualquer lugar. Endereço: superflowbyclaude.vercel.app (cada envio ao GitHub atualiza sozinho).",
    steps: ["vercel.com → entrar com o GitHub → importar superflowbyclaude", "Environment Variables: VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY (as mesmas do .env.local)", "Deploy"],
  },
  {
    id: "auth-url", title: "Avisar o Supabase do endereço novo", why: "Sem isso, e-mails de redefinir senha e convites apontam para o lugar errado.",
    steps: ["Supabase → Authentication → URL Configuration", "Site URL = https://superflowbyclaude.vercel.app", "Redirect URLs = https://superflowbyclaude.vercel.app/**"],
  },
  {
    id: "signup", title: "Deixar o cadastro ligado no Supabase", why: "Quem recebe o link de convite precisa criar a conta. Quem se cadastra sem convite fica aguardando a sua liberação (Equipe → Novos cadastros).",
    steps: ["Supabase → Authentication → Sign In / Providers → ligar \"Allow new users to sign up\" e salvar"],
  },
  {
    id: "motor", title: "Ligar o motor de prospecção", why: "Para buscar leads no Google Maps de graça.", auto: "motor",
    steps: ["Docker Desktop aberto", "Pasta motor-prospeccao: .env com MOTOR_SENHA + docker compose up -d", "Prospecção → Configurações → senha → Testar → Salvar"],
  },
  {
    id: "apify-token", title: "Token da Apify", why: "Só se for usar a Apify em vez do motor próprio.", optional: true,
    steps: ["Supabase → Edge Functions → Secrets", "Nome APIFY_TOKEN, valor = seu token da Apify"],
  },
  {
    id: "leaked-pw", title: "Proteção contra senhas vazadas", why: "Recomendação de segurança do Supabase (pode exigir plano pago).", optional: true,
    steps: ["Supabase → Authentication → Attack Protection", "Ligar \"Leaked password protection\""],
  },
  {
    id: "dns-site", title: "Apontar o rgmarketingbr.com para a Vercel", why: "O site da agência e a página /diagnostico só abrem no domínio novo depois disso.",
    steps: ["Hostinger → Domínios → rgmarketingbr.com → Registros DNS", "Apagar os registros A de @ e o CNAME de www que apontam para o estacionamento (2.57.91.91)", "Criar A @ → 216.198.79.1 e CNAME www → de2a35d22f836ca9.vercel-dns-017.com"],
  },
  {
    id: "codigos-anuncio", title: "Código em cada anúncio da Campanha A", why: "Para saber qual vídeo trouxe cada conversa do WhatsApp.",
    steps: ["Gerenciador de Anúncios → anúncio de mensagens → mensagem pronta", "Usar \"Olá! Quero meu vídeo demo (A1)\" (A2, A3 nos outros vídeos, E1 no estático)", "Ao cadastrar o lead no Superflow, preencher o campo Código do anúncio"],
  },
  {
    id: "cerebro-ligar", title: "Ligar o Segundo cérebro", why: "O robô pessoal (anotações, tarefas, lembretes, gastos e resumo das 8h) está pronto; falta o bot e o seu Telegram.",
    steps: ["@BotFather → /newbot → Superflow › Segundo cérebro › Colar token", "Gerar link → Iniciar no Telegram", "Mandar resumo agora para testar"],
  },
  {
    id: "telegram-vendas", title: "Ligar as vendas pelo Telegram", why: "O sistema já está pronto; falta conectar o bot e a NXGate (as chaves vão direto para o cofre do banco).",
    steps: ["@BotFather → /newbot → Superflow › Meus robôs › Novo robô (cole o token ali mesmo)", "NXGate › API → chave + segredo HMAC → Superflow › Gateways › Colar chaves", "Bot como admin nos grupos/canais VIP (convidar + banir)", "Fluxos → criar o fluxo, ligar o robô e cadastrar os planos", "Fazer um PIX de teste de R$ 1", "Opcional: SyncPay (Client ID + Secret) como segundo gateway", "Opcional: tokens da Meta, TikTok e UTMify em Trackeamento"],
  },
  {
    id: "celular", title: "Conferir o Superflow no celular", why: "Os ajustes de celular (tabelas em cartões, formulários por baixo em tela cheia, arrastar com o dedo, agenda em lista, notas no topo, menu compacto, toques maiores e teclado) estão numa versão separada, esperando você testar e aprovar.",
    steps: ["Abrir a prévia da versão celular-responsivo no celular e entrar com sua conta", "Testar Financeiro, CRM, Prospecção, Tarefas, Conteúdo e Telegram", "Se estiver tudo certo, me avisar para juntar na versão principal"],
  },
  {
    id: "dominio", title: "Domínio próprio", why: "Ex.: app.rgmarketing.com.br no lugar do endereço da Vercel.", optional: true,
    steps: ["Vercel → projeto → Settings → Domains → adicionar", "No registro do domínio, criar o CNAME que a Vercel mostrar", "Repetir o passo \"Avisar o Supabase do endereço novo\" com o domínio"],
  },
];

/** Funções já planejadas que ficaram para depois (por decisão sua). */
export const PLANNED: { id: string; title: string; what: string; where: string }[] = [
  {
    id: "cerebro-ia", title: "Segundo cérebro · fase 2 (texto livre e áudio)",
    what: "Escrever ou mandar áudio do jeito que fala (\"gastei 40 no mercado\", \"me lembra sexta 10h de ligar pro contador\", \"quanto gastei com comida este mês?\"). Áudio vira texto, a API do Claude (modelo barato) escolhe a ação e responde com os seus dados; limite de gasto por mês e confirmação antes de gravar.",
    where: "Edge function cerebro + chave da API do Claude no cofre · Geral › Segundo cérebro",
  },
  {
    id: "relacionamento", title: "Relacionamento com clientes",
    what: "Frequência ideal de contato por cliente, lista \"Falar agora\" com quem está atrasado, botão \"Falei hoje\" e último contato calculado sozinho. Entra também na Central do dia.",
    where: "Comercial (aba Relacionamento) + Central do dia",
  },
  { id: "1take5reels", title: "1 take, 5 reels", what: "Gravar 1 vez e editar 5 versões (CapCut), com 5 ganchos e 5 legendas.", where: "Claude + CapCut · Conteúdo (fase 2)" },
  { id: "emalta-auto", title: "Em alta automático", what: "Busca diária em fontes (RSS, blogs) com resumo às 7h.", where: "Edge function + pg_cron · Conteúdo › Em alta" },
  { id: "ig-skill", title: "Instagram Agent Skill completa e Content Principles", what: "Régua oficial, roteiro cronometrado, pesquisa de nicho e auditoria do que já foi postado.", where: "Claude Code / Claude (app)" },
  { id: "watch", title: "Watch (analisar vídeo de referência)", what: "O Claude assiste um reel e devolve gancho e estrutura.", where: "Claude Code · Conteúdo › Referências" },
];
