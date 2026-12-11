import {
  LayoutDashboard, Sun, ListTodo, FolderKanban, Target, Workflow, Network,
  KanbanSquare, Users, Search, MessageSquareText, MessagesSquare, Gauge,
  Megaphone, NotebookPen, PackageCheck, Plug, FileText, Globe,
  Wallet, ArrowLeftRight, Receipt, CreditCard, PiggyBank,
  BarChart3, Bot, Landmark, Repeat, Crown, Link2, TriangleAlert, Radar, Webhook,
  Settings, Trash2, UsersRound, CalendarRange, Rocket, ShoppingBag, Dumbbell, Car, BookHeart, Smartphone, Brain, type LucideIcon,
} from "lucide-react";
import { FEATURES } from "@/lib/features";

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
  /** Fase do roadmap em que a tela fica pronta (0 = já existe). */
  phase: number;
  description: string;
}

export interface NavSection {
  id: string;
  label: string;
  items: NavItem[];
}

const SECTIONS: NavSection[] = [
  {
    id: "geral",
    label: "Geral",
    items: [
      { path: "/", label: "Dashboard", icon: LayoutDashboard, phase: 0, description: "Visão geral de todos os negócios." },
      { path: "/hoje", label: "Hoje · Central do dia", icon: Sun, phase: 0, description: "Tudo que precisa de você numa lista só, rascunhos para aprovar, agenda e tarefas do dia." },
      { path: "/planos", label: "Planos de ação", icon: Rocket, phase: 0, description: "Planos em etapas com scripts, prompts e números, ligando as outras abas." },
      { path: "/tarefas", label: "Tarefas", icon: ListTodo, phase: 0, description: "Listas, kanban e fluxos de produção num sistema só." },
      { path: "/projetos", label: "Projetos", icon: FolderKanban, phase: 0, description: "Iniciativas, entregas e próximas ações." },
      { path: "/diario", label: "Diário", icon: BookHeart, phase: 0, description: "Feedback diário com perguntas editáveis e histórico da rotina." },
      { path: "/cerebro", label: "Segundo cérebro", icon: Brain, phase: 0, description: "Robô de Telegram só seu: anotação, tarefa, lembrete, gasto, agenda, pendentes e resumo do dia." },
      { path: "/metas", label: "Metas", icon: Target, phase: 0, description: "Objetivos com etapas que viram tarefas." },
      { path: "/funis", label: "Funis", icon: Workflow, phase: 0, description: "Canvas visual de funis e jornadas." },
    ],
  },
  {
    id: "crm",
    label: "CRM Agência",
    items: [
      { path: "/agencia", label: "Dashboard da Agência", icon: Gauge, phase: 0, description: "Clientes, propostas, receita e demandas da agência." },
      { path: "/comercial", label: "Comercial", icon: KanbanSquare, phase: 0, description: "Pipeline, clientes, propostas, jornada, conversões e contatos." },
      { path: "/prospeccao", label: "Prospecção", icon: Search, phase: 0, description: "Busca de empresas no Google Maps (Apify), mapa e lista de prospects." },
      { path: "/scripts", label: "Scripts", icon: MessageSquareText, phase: 0, description: "Mensagens prontas por segmento, com variáveis." },
      { path: "/formularios", label: "Formulários", icon: FileText, phase: 0, description: "Páginas de formulário do site: editar perguntas, criar novas e ver respostas." },
      { path: "/whatsapp", label: "WhatsApp", icon: MessagesSquare, phase: 0, description: "WhatsApp simulado ligado ao CRM (o real entra nas integrações)." },
    ],
  },
  {
    id: "marketing",
    label: "Marketing",
    items: [
      { path: "/marketing", label: "Marketing", icon: Megaphone, phase: 0, description: "Plano do mês, campanhas, conteúdos, vídeos, calendário e ideias." },
      { path: "/marketing/conteudo", label: "Conteúdo", icon: NotebookPen, phase: 0, description: "Social media: pauta, peças, calendário, ganchos, referências e análise." },
      { path: "/site", label: "Site", icon: Globe, phase: 0, description: "Domínios, subdomínios, páginas e formulários do site da agência." },
      { path: "/marketing/campanhas-dashboard", label: "Dashboard de Campanhas", icon: BarChart3, phase: 0, description: "Investimento e resultado das campanhas (Meta/Google)." },
      { path: "/marketing/entregas", label: "Entregas", icon: PackageCheck, phase: 0, description: "Entregas para clientes com prazos e aprovação." },
    ],
  },
  {
    id: "financeiro",
    label: "Financeiro",
    items: [
      { path: "/financeiro", label: "Visão geral", icon: Wallet, phase: 0, description: "Entradas, saídas e saldo por negócio." },
      { path: "/financeiro/lancamentos", label: "Lançamentos", icon: ArrowLeftRight, phase: 0, description: "Todas as entradas e saídas." },
      { path: "/financeiro/fluxo-de-caixa", label: "Fluxo de caixa", icon: CalendarRange, phase: 0, description: "Calendário do mês com o saldo projetado dia a dia." },
      { path: "/financeiro/contas", label: "Pagar e receber", icon: Receipt, phase: 0, description: "Contas a pagar, a receber e recorrências." },
      { path: "/financeiro/assinaturas", label: "Assinaturas", icon: Repeat, phase: 0, description: "Ferramentas, IA e streaming: vencimentos e custo por mês e por ano." },
      { path: "/financeiro/carteira", label: "Carteira e patrimônio", icon: CreditCard, phase: 0, description: "Contas, cartões, dívidas e patrimônio líquido." },
      { path: "/financeiro/reservas", label: "Reservas e metas", icon: PiggyBank, phase: 0, description: "Reservas e metas financeiras." },
    ],
  },
  {
    id: "pessoal",
    label: "Pessoal",
    items: [
      { path: "/pessoal/tiktok-shop", label: "TikTok Shop", icon: ShoppingBag, phase: 0, description: "Produtos, vídeos, diário e quanto você precisa fazer por dia para bater a meta." },
      { path: "/pessoal/treino", label: "Treino e dieta", icon: Dumbbell, phase: 0, description: "Nível de evolução, avaliações físicas, treinos e dieta." },
      { path: "/pessoal/veiculos", label: "Veículos", icon: Car, phase: 0, description: "Manutenções, peças e gastos de cada veículo, com histórico." },
    ],
  },
  {
    id: "telegram",
    label: "Telegram",
    items: [
      { path: "/telegram", label: "Dashboard", icon: BarChart3, phase: 0, description: "Vendas, conversão e o que está acontecendo agora nos robôs." },
      { path: "/telegram/pendencias", label: "Pendências", icon: TriangleAlert, phase: 0, description: "O que está travando as vendas agora. Some sozinho quando resolvido." },
      { path: "/telegram/financeiro", label: "Financeiro", icon: Wallet, phase: 0, description: "PIX gerados, pagos e pendentes, de todas as gateways." },
      { path: "/telegram/clientes", label: "Clientes", icon: Users, phase: 0, description: "Leads dos robôs, situação de cada um e a conversa." },
      { path: "/telegram/robos", label: "Meus robôs", icon: Bot, phase: 0, description: "Conectar o bot do @BotFather." },
      { path: "/telegram/quadro", label: "Quadro de fluxos", icon: Network, phase: 0, description: "Monte o robô num quadro aberto: blocos, botões e setas." },
      { path: "/telegram/fluxos", label: "Fluxos", icon: Workflow, phase: 0, description: "Boas-vindas, planos, mensagens do PIX e renovação." },
      { path: "/telegram/gateways", label: "Gateways", icon: Landmark, phase: 0, description: "APIs de PIX (NXGate, PushinPay, SyncPay, WiinPay) com troca automática se uma falhar." },
      { path: "/telegram/vip", label: "Meus grupos", icon: Crown, phase: 0, description: "Grupos e canais onde o robô é admin e quem tem acesso." },
      { path: "/telegram/remarketing", label: "Remarketing", icon: Repeat, phase: 0, description: "Campanhas para a sua base: quem não pagou, ex-clientes, VIPs." },
      { path: "/telegram/rastreamento", label: "Trackeamento", icon: Radar, phase: 0, description: "Links rastreados, pixel da Meta e do TikTok e UTMify." },
      { path: "/telegram/webhooks", label: "Webhooks", icon: Webhook, phase: 0, description: "Avisar outro sistema (n8n, Make, CRM) quando algo acontece." },
      { path: "/telegram/biolink", label: "Bio link", icon: Link2, phase: 0, description: "Página com todos os seus links, com visitas e cliques." },
    ],
  },
  {
    id: "sistema",
    label: "Sistema",
    items: [
      { path: "/widgets", label: "Widgets do iPhone", icon: Smartphone, phase: 0, description: "Resumos para a tela inicial do iPhone via app Scriptable." },
      { path: "/integracoes", label: "Integrações", icon: Plug, phase: 0, description: "O que está ligado, o que falta você configurar e o que vem depois." },
      { path: "/configuracoes", label: "Configurações", icon: Settings, phase: 0, description: "Perfil, negócios, aparência e preferências." },
      { path: "/equipe", label: "Equipe", icon: UsersRound, phase: 0, description: "Convidar outra pessoa e definir o acesso." },
      { path: "/lixeira", label: "Lixeira", icon: Trash2, phase: 0, description: "Itens excluídos nos últimos 30 dias." },
    ],
  },
];

/** Seções visíveis (módulos desligados em FEATURES somem do menu e das rotas). */
export const NAV = SECTIONS.filter((s) => (s.id !== "telegram" || FEATURES.telegram) && (s.id !== "pessoal" || FEATURES.pessoal))
  // Telegram: por enquanto só as telas prontas aparecem no menu.
  .map((s) => (s.id === "telegram" ? { ...s, items: s.items.filter((i) => i.phase === 0) } : s));

export const ALL_NAV_ITEMS = NAV.flatMap((s) => s.items);

export const PHASE_LABEL: Record<number, string> = {
  0: "Base",
  1: "Fase 1 · Produtividade",
  2: "Fase 2 · Financeiro",
  3: "Fase 3 · Comercial",
  4: "Fase 4 · Marketing",
  5: "Fase 5 · Telegram (painel)",
  6: "Fase 6 · Telegram (vendas)",
  7: "Integrações",
};
