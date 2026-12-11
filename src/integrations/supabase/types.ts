// Tipos das tabelas usadas no app.
// Quando quiser tipos 100% gerados do banco:
//   npx supabase gen types typescript --project-id jxzogffjeedimdvcliqp > src/integrations/supabase/database.types.ts

export type BusinessKind = "pessoal" | "agencia" | "saas" | "infoproduto" | "servico" | "telegram" | "outro";
export type Priority = "baixa" | "media" | "alta" | "urgente";
export type TaskStatus = "pendente" | "em_andamento" | "aguardando" | "concluida";
export type Recurrence = "none" | "daily" | "weekdays" | "weekly" | "monthly" | "yearly";
export type MemberRole = "owner" | "admin" | "member" | "viewer";

export interface Workspace {
  id: string;
  name: string;
  owner_id: string;
  settings: Record<string, unknown>;
  /** "pessoal" = só seu; "equipe" = espaço compartilhado. */
  kind: "pessoal" | "equipe";
}

export interface Business {
  id: string;
  workspace_id: string;
  name: string;
  kind: BusinessKind;
  color: string | null;
  icon: string | null;
  position: number;
  archived_at: string | null;
}

export interface Profile {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  phone: string | null;
  timezone: string;
}

export interface WorkFlow {
  id: string;
  workspace_id: string;
  name: string;
  color: string | null;
  position: number;
  is_system: boolean;
}

export interface TaskList {
  id: string;
  workspace_id: string;
  business_id: string | null;
  name: string;
  color: string | null;
  position: number;
  deleted_at: string | null;
}

export interface Task {
  id: string;
  workspace_id: string;
  business_id: string | null;
  list_id: string | null;
  flow_id: string | null;
  project_id: string | null;
  goal_id: string | null;
  contact_id: string | null;
  title: string;
  notes: string | null;
  status: TaskStatus;
  priority: Priority;
  tags: string[];
  is_important: boolean;
  my_day_date: string | null;
  due_date: string | null;
  reminder_at: string | null;
  recurrence: Recurrence;
  assignee_id: string | null;
  position: number;
  completed_at: string | null;
  created_by: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskStep {
  id: string;
  workspace_id: string;
  task_id: string;
  title: string;
  done: boolean;
  position: number;
}

export interface Project {
  id: string;
  workspace_id: string;
  business_id: string | null;
  contact_id: string | null;
  name: string;
  description: string | null;
  category: string | null;
  status: string;
  progress: number;
  priority: Priority;
  start_date: string | null;
  deadline: string | null;
  link: string | null;
  next_actions: string[];
  color: string | null;
  position: number;
  deleted_at: string | null;
  created_at: string;
}

export interface Goal {
  id: string;
  workspace_id: string;
  business_id: string | null;
  project_id: string | null;
  title: string;
  description: string | null;
  category: string | null;
  status: "ativa" | "pausada" | "concluida";
  priority: Priority;
  target_value: number | null;
  current_value: number;
  deadline: string | null;
  color: string | null;
  position: number;
  completed_at: string | null;
  deleted_at: string | null;
  created_at: string;
}

export interface GoalStep {
  id: string;
  workspace_id: string;
  goal_id: string;
  title: string;
  done: boolean;
  position: number;
}

export interface Funnel {
  id: string;
  workspace_id: string;
  business_id: string | null;
  name: string;
  nodes: unknown[];
  edges: unknown[];
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

/* ------------------------------ Financeiro ------------------------------ */

export type AccountType = "corrente" | "dinheiro" | "reserva" | "investimento" | "carteira_digital" | "gateway" | "outro";
export type TxType = "entrada" | "saida" | "transferencia";
export type UseType = "pessoal" | "negocio" | "misto";
export type BillRecurrence = "none" | "weekly" | "monthly" | "yearly";

export interface FinAccount {
  id: string; workspace_id: string; business_id: string | null; name: string; type: AccountType;
  bank: string | null; initial_balance: number; color: string | null; archived_at: string | null; created_at: string;
  /** Número da conta no banco (reconhece transferências entre as suas contas na importação de extrato). */
  number: string | null;
}

export interface CreditCard {
  id: string; workspace_id: string; business_id: string | null; name: string; brand: string | null;
  last_digits: string | null; credit_limit: number; closing_day: number | null; due_day: number | null;
  color: string | null; archived_at: string | null; created_at: string;
}

export interface FinCategory {
  id: string; workspace_id: string; name: string; kind: "entrada" | "saida" | "ambos";
  color: string | null; icon: string | null; essential: boolean;
}

export interface Transaction {
  id: string; workspace_id: string; business_id: string | null; type: TxType; amount: number; date: string;
  description: string; category_id: string | null; account_id: string | null; card_id: string | null;
  to_account_id: string | null; method: string | null; status: "pago" | "pendente"; essential: boolean;
  use_type: UseType; project_id: string | null; contact_id: string | null; source_type: string | null;
  source_id: string | null; notes: string | null; deleted_at: string | null; created_at: string;
  /** Impressão digital da linha do extrato importado (null = lançado à mão). */
  import_key: string | null;
}

export interface Payable {
  id: string; workspace_id: string; business_id: string | null; title: string; category_id: string | null;
  amount: number; due_date: string; paid_date: string | null;
  status: "pendente" | "pago" | "atrasado" | "cancelado" | "parcial"; method: string | null;
  recurrence: BillRecurrence; debt_id: string | null; card_id: string | null; account_id: string | null;
  installment_number: number | null; notes: string | null; created_at: string;
  /** Quanto já foi pago em pagamentos parciais (amortizações). */
  paid_amount: number;
  /** Financeiro › Assinaturas: é uma assinatura (Claude, streaming…), paga sozinha no vencimento (auto_pay) e link do serviço. */
  is_subscription?: boolean; auto_pay?: boolean; link?: string | null;
  /** Assinatura em dólar: valor em US$ e cotação usada (amount fica em reais). */
  currency?: "BRL" | "USD"; amount_foreign?: number | null; fx_rate?: number | null;
}

export interface PayablePayment {
  id: string; workspace_id: string; payable_id: string; amount: number; date: string;
  account_id: string | null; notes: string | null; created_at: string;
}

export interface Receivable {
  id: string; workspace_id: string; business_id: string | null; contact_id: string | null; proposal_id: string | null;
  title: string; category_id: string | null; amount: number; expected_date: string; received_date: string | null;
  status: "previsto" | "recebido" | "atrasado" | "cancelado" | "parcial"; recurrence: BillRecurrence;
  account_id: string | null; notes: string | null; created_at: string;
}

export interface Debt {
  id: string; workspace_id: string; business_id: string | null; name: string; creditor: string | null;
  total_amount: number; installments_total: number; installment_amount: number | null; first_due_date: string | null;
  interest_rate: number | null; status: "ativa" | "quitada" | "atrasada" | "renegociada" | "cancelada";
  notes: string | null; created_at: string;
}

export interface FinGoal {
  id: string; workspace_id: string; business_id: string | null; name: string;
  kind: "reserva" | "faturamento" | "emergencia" | "independencia"; target: number;
  period: "mensal" | "anual" | "unico" | null; deadline: string | null; color: string | null;
  status: "ativa" | "pausada" | "concluida"; created_at: string;
}

export interface Reserve {
  id: string; workspace_id: string; goal_id: string | null; name: string; amount: number; date: string;
  status: "ativa" | "concluida" | "arquivada"; notes: string | null; created_at: string;
}

/* ------------------------------ Comercial ------------------------------ */

export type ContactStatus = "lead" | "em_negociacao" | "cliente_ativo" | "pausado" | "cancelado" | "perdido";
export type Temperature = "frio" | "morno" | "quente";

export interface Contact {
  id: string; workspace_id: string; business_id: string | null; kind: "pessoa" | "empresa"; name: string;
  company: string | null; contact_person: string | null; email: string | null; phone: string | null; whatsapp: string | null;
  instagram: string | null; website: string | null; city: string | null; state: string | null; country: string | null;
  segment: string | null; source: string | null; status: ContactStatus; temperature: Temperature | null; priority: Priority;
  plan_name: string | null; monthly_value: number | null; start_date: string | null; services: string[];
  next_action: string | null; next_contact_at: string | null; notes: string | null; meta: Record<string, unknown>;
  deleted_at: string | null; created_at: string; updated_at: string;
}

export interface TemperatureRule { temperature: "quente" | "morno" | "frio"; contains: string[] }
export interface Pipeline {
  id: string; workspace_id: string; business_id: string | null; name: string; position: number;
  archived_at?: string | null;
  /** Regras para a temperatura automática na importação de leads. */
  temperature_rules?: { rules: TemperatureRule[]; fallback: "quente" | "morno" | "frio" } | null;
}

export interface PipelineStage {
  id: string; workspace_id: string; pipeline_id: string; name: string; position: number;
  outcome: "open" | "won" | "lost"; set_contact_status: ContactStatus | null; color: string | null;
}

export interface Deal {
  id: string; workspace_id: string; business_id: string | null; contact_id: string; pipeline_id: string; stage_id: string;
  title: string; value: number | null; recurring_value: number | null; expected_close: string | null;
  status: "open" | "won" | "lost"; lost_reason: string | null; position: number; closed_at: string | null;
  deleted_at: string | null; created_at: string; updated_at: string;
}

export interface Activity {
  id: string; workspace_id: string; business_id: string | null; contact_id: string | null; deal_id: string | null;
  category: "contato" | "conversao"; type: string; channel: string | null; summary: string | null; notes: string | null;
  outcome: string | null; value: number | null; at: string; next_follow_up_at: string | null;
  campaign_id: string | null; origin: string; created_at: string;
}

export interface Service {
  id: string; workspace_id: string; business_id: string | null; name: string; description: string | null;
  default_price: number | null; recurring: boolean; active: boolean;
}

export type ProposalStatus = "rascunho" | "enviada" | "em_negociacao" | "aprovada" | "recusada" | "expirada";

export interface Proposal {
  id: string; workspace_id: string; business_id: string | null; contact_id: string; deal_id: string | null; title: string;
  status: ProposalStatus; monthly_value: number; setup_fee: number; min_term_months: number | null;
  payment_method: string | null; billing_day: number | null; valid_until: string | null; sent_at: string | null;
  approved_at: string | null; notes: string | null; deleted_at: string | null; created_at: string;
}

export interface ProposalItem {
  id: string; workspace_id: string; proposal_id: string; service_id: string | null; description: string;
  quantity: number; unit_price: number; recurring: boolean; position: number;
}

export type JourneyMoment = "antes_fechar" | "onboarding" | "execucao" | "revisao";

export interface JourneyItem {
  id: string; workspace_id: string; business_id: string | null; contact_id: string | null; moment: JourneyMoment;
  title: string; description: string | null; done: boolean; due_date: string | null; position: number;
}

export interface ScriptSegment {
  id: string; workspace_id: string; name: string; description: string | null; service_type: string | null;
  categories: string[]; is_default: boolean; archived_at: string | null; position: number;
  variables: Record<string, string>;
}

export interface Script {
  id: string; workspace_id: string; segment_id: string | null; title: string; category: string | null;
  moment: string | null; channel: string; body: string; tags: string[]; favorite: boolean;
  archived_at: string | null; created_at: string; updated_at: string;
  /** Nome do texto principal (ex.: "Formal"). */
  body_label: string | null;
  /** Outras versões do mesmo script. */
  variations: { label: string; body: string }[];
  position: number;
}

/** Segundo cérebro: robô de Telegram só do dono (token no cofre, nunca aqui). */
export interface BrainBot {
  id: string; user_id: string; workspace_id: string; business_id: string | null; username: string | null;
  telegram_bot_id: number | null; token_secret_id: string | null; tg_user_id: number | null; chat_id: number | null;
  link_expires_at: string | null; summary_on: boolean; summary_hour: number; last_summary_on: string | null;
  webhook_set_at: string | null; last_error: string | null;
  ai_key_secret_id: string | null; ai_on: boolean; ai_cap_brl: number; ai_month: string | null; ai_cost_brl: number; ai_calls: number;
}

export interface UserNote { id: string; user_id: string; body: string; done: boolean; page: string | null; position: number; created_at: string }

export interface ChatThread {
  id: string; workspace_id: string; business_id: string | null; contact_id: string; channel: string;
  mode: "simulado" | "real"; last_message_at: string; created_at: string;
}

export interface ChatMessage { id: string; workspace_id: string; thread_id: string; direction: "in" | "out"; body: string; at: string }

/* ------------------------------ Prospecção ------------------------------ */

export interface Prospect {
  id: string; workspace_id: string; search_id: string | null; campaign_id: string | null; place_id: string | null;
  name: string; category: string | null; niche: string | null; address: string | null; neighborhood: string | null;
  city: string | null; state: string | null; country: string | null; latitude: number | null; longitude: number | null;
  phone: string | null; whatsapp: string | null; email: string | null; website: string | null; instagram: string | null;
  facebook: string | null; maps_url: string | null; rating: number | null; reviews_count: number | null;
  status: string; temperature: string | null; priority: string; score: number | null; score_reasons: string[];
  notes: string | null; last_approach_at: string | null; converted_contact_id: string | null; created_at: string;
  linkedin: string | null; tiktok: string | null; youtube: string | null; x_profile: string | null;
  emails: string[]; email_host: string | null; tech: ProspectTech | null; intent_score: number | null;
  opening_hours: Record<string, string[]> | null; price_range: string | null; source: string;
  enriched_at: string | null; enrich_error: string | null;
  /** Abordagens e mudanças registradas (mais novo primeiro). */
  approach_history: { at: string; kind: string; note?: string | null }[] | null;
  raw_data?: Record<string, unknown> | null;
}

/** Sinais do site do prospect (preenchidos pelo enriquecimento). */
export interface ProspectTech {
  fb_pixel: boolean; google_ads_tag: boolean; analytics: boolean; bing_ads: boolean; linkedin_insight: boolean;
  tiktok_pixel: boolean; cms: string | null; mobile_friendly: boolean;
}

export interface ProspectSearch {
  id: string; workspace_id: string; name: string | null; is_saved: boolean; filters: Record<string, unknown>;
  status: string; location: string | null; requested_limit: number | null; result_count: number; new_count: number;
  duplicate_count: number; error_message: string | null; started_at: string | null; finished_at: string | null; created_at: string;
  provider: string; job_ids: string[]; progress: { etapa?: string; feitos?: number; total?: number } | null;
}

export interface ProspectCampaign {
  id: string; workspace_id: string; name: string; niche: string | null; location: string | null;
  objective: string | null; status: string; created_at: string;
}

/* ------------------------------ Marketing ------------------------------ */

export type ContentStage = "ideia" | "roteiro" | "gravacao" | "edicao" | "revisao" | "aprovado" | "agendado" | "publicado" | "pausado";

export interface ContentItem {
  id: string; workspace_id: string; business_id: string | null; contact_id: string | null; campaign_id: string | null;
  project_id: string | null; title: string; kind: string; channel: string | null; objective: string | null;
  stage: ContentStage; priority: Priority; responsible_id: string | null; script: string | null; caption: string | null;
  recording_at: string | null; due_date: string | null; publish_at: string | null; file_url: string | null;
  notes: string | null; position: number; deleted_at: string | null; created_at: string; updated_at: string;
  /** Módulo Conteúdo. */
  pillar: string | null; hook: string | null; hook_formula_id: number | null; cta: string | null;
  art_url: string | null; video_url: string | null; recording_id: string | null;
  checklist: Record<string, boolean>;
}

export interface HookFormula { id: number; name: string; template: string }
export interface Hook {
  id: string; workspace_id: string; business_id: string | null; text: string; template: string | null; formula_id: number | null;
  niche: string | null; kind: string | null; views: number | null; source: string | null; link: string | null;
  score: number | null; verdict: string | null; weakest: string | null; created_at: string;
}
export interface ContentStory {
  id: string; workspace_id: string; business_id: string | null; title: string; happened_on: string | null; body: string | null;
  number: string | null; result: string | null; tags: string[]; used_item_ids: string[]; created_at: string;
}
export interface ClientQuestion { id: string; workspace_id: string; business_id: string | null; text: string; asked_on: string; origin: string | null; used: boolean; created_at: string }
export interface RecordingTopic { assunto: string; caso?: string; numero?: string; formato?: string; minutos?: number }
export type RecordingStatus = "pauta" | "gravado" | "transcrito" | "mapa" | "pecas";
export interface Recording {
  id: string; workspace_id: string; business_id: string | null; title: string; recorded_on: string | null; topics: RecordingTopic[];
  audio_url: string | null; transcript: string | null; status: RecordingStatus; created_at: string;
}
export interface ReferenceAccount { id: string; workspace_id: string; handle: string; followers: number | null; median_views: number | null; grp: "diretas" | "vizinhas" | "grandes"; notes: string | null; created_at: string }
export interface ReferencePost { id: string; workspace_id: string; account_id: string; views: number | null; hook: string | null; format: string | null; link: string | null; posted_on: string | null; created_at: string }
export interface ContentMetric {
  id: string; workspace_id: string; item_id: string; measured_on: string; views: number | null; reach: number | null;
  non_follower_pct: number | null; retention3s: number | null; saves: number | null; shares: number | null; comments: number | null;
  follows: number | null; dms: number | null; note: string | null; created_at: string;
}
export interface TrendItem { id: string; workspace_id: string; link: string | null; source: string | null; summary: string; tag: "potencial" | "explicar" | "pular"; found_on: string; created_at: string }
export interface ContentSettings { workspace_id: string; frequency: string | null; platforms: string | null; persona: string | null }

export type CampaignStatus = "planejada" | "ativa" | "pausada" | "encerrada";

export interface Campaign {
  id: string; workspace_id: string; business_id: string | null; contact_id: string | null; name: string; platform: string;
  objective: string | null; status: CampaignStatus; daily_budget: number | null; total_budget: number | null;
  spend: number; impressions: number; clicks: number; leads: number; sales: number; revenue: number;
  start_date: string | null; end_date: string | null; landing_page: string | null; tracking_param: string | null;
  region: string | null; notes: string | null; deleted_at: string | null; created_at: string; updated_at: string;
}

export type DeliveryStatus = "pendente" | "em_producao" | "em_revisao" | "enviado_cliente" | "aprovado" | "reprovado" | "publicado";

export interface Delivery {
  id: string; workspace_id: string; business_id: string | null; contact_id: string | null; proposal_id: string | null;
  title: string; type: string | null; due_date: string | null; status: DeliveryStatus; responsible_id: string | null;
  links: string | null; client_comments: string | null; notes: string | null; deleted_at: string | null;
  created_at: string; updated_at: string;
}

export interface MarketingPlan {
  id: string; workspace_id: string; business_id: string | null; month: string; goal: string | null; audience: string | null;
  offer: string | null; channels: string[]; notes: string | null; updated_at: string;
}

/* ------------------------------ Central do dia ------------------------------ */

export interface Appointment {
  id: string; workspace_id: string; business_id: string | null; contact_id: string | null; title: string;
  starts_at: string; ends_at: string | null; location: string | null; link: string | null; notes: string | null;
  source: string; external_id: string | null; created_at: string; updated_at: string;
}

export interface AssistantDraft {
  id: string; workspace_id: string; business_id: string | null; contact_id: string | null;
  source_type: "followup" | "proposta"; source_id: string; channel: string; title: string; body: string;
  status: "pendente" | "aprovado" | "descartado"; decided_at: string | null; created_at: string;
}

export interface AssistantDigest { id: string; workspace_id: string; slot: string; counts: Record<string, number>; created_at: string }

/* ------------------------------ Patrimônio ------------------------------ */

export type AssetKind = "investimento" | "imovel" | "veiculo" | "outro";

export interface FinAsset {
  id: string; workspace_id: string; business_id: string | null; name: string; kind: AssetKind; value: number;
  value_date: string; notes: string | null; archived_at: string | null; created_at: string; updated_at: string;
}

export interface NetWorthSnapshot {
  id: string; workspace_id: string; month: string; accounts: number; goods: number; debts: number; net: number; updated_at: string;
}

/* ------------------------------ Planos de ação ------------------------------ */

export type ActionPlanStatus = "ativo" | "pausado" | "concluido";
export type ActionAssetKind = "script" | "prompt" | "nota" | "link";

export interface ActionPlan {
  id: string; workspace_id: string; business_id: string | null; title: string; goal: string | null; summary: string | null;
  document: string | null; doc_url: string | null; status: ActionPlanStatus; created_at: string; updated_at: string;
}

export interface ActionPlanStep {
  id: string; workspace_id: string; plan_id: string; phase: string; position: number; title: string; details: string | null;
  link_path: string | null; link_label: string | null; repeat: boolean; due_date: string | null; done_at: string | null; created_at: string;
}

export interface ActionPlanAsset {
  id: string; workspace_id: string; plan_id: string; step_id: string | null; kind: ActionAssetKind; title: string;
  body: string | null; url: string | null; position: number; created_at: string;
}

export interface ActionPlanCheckin {
  id: string; workspace_id: string; plan_id: string; week_start: string; values: Record<string, number | null>; notes: string | null; created_at: string;
}

/* ------------------------------ Módulos pessoais ------------------------------ */
export interface TtsSettings {
  workspace_id: string; month_goal: number; avg_commission_pct: number; avg_price: number;
  orders_per_video: number; videos_per_day_goal: number; lives_per_week_goal: number;
}
export type TtsSampleStatus = "quero" | "solicitada" | "a_caminho" | "recebida" | "sem_amostra";
export type TtsProductStatus = "ideia" | "testando" | "vencedor" | "pausado" | "descartado";
export interface TtsProduct {
  id: string; workspace_id: string; name: string; link: string | null; category: string | null; price: number | null;
  commission_pct: number | null; sample_status: TtsSampleStatus; status: TtsProductStatus; notes: string | null; created_at: string;
}
export type TtsVideoStatus = "ideia" | "roteiro" | "gravado" | "editado" | "postado";
export interface TtsVideo {
  id: string; workspace_id: string; product_id: string | null; title: string; status: TtsVideoStatus; planned_for: string | null;
  posted_on: string | null; link: string | null; views: number; clicks: number; orders: number; gmv: number; commission: number;
  notes: string | null; created_at: string;
}
export interface TtsDay {
  id: string; workspace_id: string; day: string; videos_posted: number; lives: number; live_minutes: number;
  orders: number; gmv: number; commission: number; notes: string | null;
}
export interface Vehicle {
  id: string; workspace_id: string; name: string; plate: string | null; brand: string | null; model: string | null;
  year: number | null; color: string | null; current_km: number | null; notes: string | null; archived_at: string | null; created_at: string;
}
export type VehicleServiceCategory = "manutencao" | "revisao" | "pneus" | "combustivel" | "documentacao" | "seguro" | "lavagem" | "multa" | "outros";
export interface ServiceItem { desc: string; qty: number; unit: number; discount?: number }
export interface VehicleService {
  id: string; workspace_id: string; vehicle_id: string; date: string; km: number | null; category: VehicleServiceCategory;
  shop: string | null; shop_phone: string | null; os_number: string | null; items: ServiceItem[]; total: number;
  notes: string | null; next_date: string | null; next_km: number | null; to_finance: boolean; created_at: string;
}
export interface BodyAssessment {
  id: string; workspace_id: string; date: string; evaluator: string | null; place: string | null; age: number | null; sex: "M" | "F" | null;
  weight: number | null; height: number | null; protocol: string | null; fat_pct: number | null; fat_kg: number | null; lean_kg: number | null;
  muscle_kg: number | null; residual_kg: number | null; bone_kg: number | null; bio_fat_pct: number | null; bio_muscle_pct: number | null;
  skinfolds: Record<string, number>; circumferences: Record<string, number>; goal: string | null; anamnese: string | null;
  notes: string | null; next_date: string | null; created_at: string;
}
export interface Exercise { name: string; sets?: string; reps?: string; load?: string; rest?: string; notes?: string }
export interface WorkoutPlan {
  id: string; workspace_id: string; name: string; focus: string | null; exercises: Exercise[]; position: number; archived_at: string | null; created_at: string;
}
export type WorkoutKind = "musculacao" | "cardio" | "luta" | "funcional" | "outro";
export interface WorkoutLog {
  id: string; workspace_id: string; date: string; plan_id: string | null; kind: WorkoutKind; duration_min: number | null;
  effort: number | null; notes: string | null; created_at: string;
}
export interface Meal { time?: string; name: string; items?: string }
export interface FitnessSettings {
  workspace_id: string; goal: string | null; target_fat_pct: number | null; target_weight: number | null; workouts_per_week: number;
  kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; water_l: number | null; meals: Meal[];
}
export interface DietLog {
  id: string; workspace_id: string; date: string; followed: "sim" | "parcial" | "nao"; water_l: number | null; kcal: number | null;
  protein_g: number | null; notes: string | null; created_at: string;
}

// Diário (privado por pessoa)
export type JournalKind = "texto" | "nota";
export interface JournalQuestion { id: string; user_id: string; text: string; kind: JournalKind; position: number; active: boolean; created_at: string }
export interface JournalEntry { id: string; user_id: string; day: string; answers: Record<string, string | number>; created_at: string; updated_at: string }

// Widgets do iPhone (resposta da RPC widget_data)
export interface WidgetBills { late: number; late_n: number; week: number; week_n: number; items: { title: string; amount: number; date: string }[] }
export interface WidgetData {
  today: string; workspace: string;
  tasks?: { title: string; due: string | null; late: boolean }[];
  pagar?: WidgetBills; receber?: WidgetBills; month?: { in: number; out: number };
  journal: { done_today: boolean; scores: { day: string; score: number }[] };
  /** Vendas dos robôs do Telegram (sem a conta de teste). */
  telegram?: { today: number; today_n: number; yesterday: number; month: number; month_n: number; pix_today: number; last: { amount: number; at: string; offer: string | null }[] };
  /** Assinaturas: custo por mês e próximas cobranças (30 dias). */
  subs?: { month: number; n: number; items: { title: string; amount: number; date: string; auto: boolean }[] };
}

/* ---------------------------- Vendas Telegram ---------------------------- */
export interface TgBot {
  id: string; workspace_id: string; business_id: string | null; name: string; username: string | null;
  telegram_bot_id: number | null; status: "ativo" | "inativo" | "erro"; last_error: string | null;
  welcome_text: string | null; gateway_id: string | null; webhook_set_at: string | null; default_flow_id: string | null; created_at: string;
  /** "ativo" = o Superflow responde; "registro" = só guardado aqui (o robô continua em outro sistema). */
  mode?: "ativo" | "registro" | "externo";
  /** Robô próprio: o que ele disse que faz (tipo "perfil" da API). */
  capabilities?: { nome?: string | null; versao?: string | null; recursos?: string[]; descricao?: string | null; atualizado?: string } | null;
  last_ingest_at?: string | null; api_key_prefix?: string | null; api_key_created_at?: string | null;
}
export interface TgGateway {
  id: string; workspace_id: string; provider: string; name: string; priority: number; active: boolean;
  fee_fixed: number; fee_percent: number; sandbox: boolean; last_error: string | null; created_at: string;
  last_error_at: string | null; fail_count: number;
}
export interface TgOffer {
  id: string; workspace_id: string; business_id: string | null; name: string; description: string | null; price: number;
  billing: "unica" | "mensal" | "anual" | "vitalicio" | "gratuita"; access_days: number | null; active: boolean;
  bot_id: string | null; gateway_id: string | null; flow_id: string | null; position: number; created_at: string;
  role: "plano" | "upsell" | "bump" | "pack"; delivery: { text?: string } | null;
  /** Etiqueta interna (só no painel). Ex.: "VIP2". */
  tag?: string | null;
}
export interface VipGroup {
  id: string; workspace_id: string; bot_id: string; chat_id: number; title: string; kind: "grupo" | "canal";
  bot_is_admin: boolean; can_invite: boolean; can_ban: boolean; can_post?: boolean; created_at: string; updated_at: string; welcome_text: string | null;
}
export interface OfferVipGroup { offer_id: string; vip_group_id: string; workspace_id: string }
export interface TgPayment {
  id: string; workspace_id: string; bot_id: string | null; lead_id: string | null; offer_id: string | null; gateway_id: string;
  external_id: string; amount: number; fee: number | null; status: "gerado" | "pago" | "expirado" | "cancelado" | "reembolsado" | "falhou" | "teste";
  paid_at: string | null; created_at: string; kind?: string; is_test?: boolean;
  bot_leads?: { first_name: string | null; last_name: string | null; username: string | null } | null;
}
export interface TgSubscription {
  id: string; lead_id: string; offer_id: string | null; vip_group_id: string | null; status: "ativa" | "expirada" | "cancelada" | "removido";
  starts_at: string; ends_at: string | null;
}
export interface PaymentEvent {
  id: number; gateway_id: string | null; payment_id: string | null; external_id: string | null; event: string | null;
  signature_ok: boolean | null; status: string; created_at: string;
}
export interface TgSecretStatus {
  bots: Record<string, { token: boolean; webhook: string | null }>;
  gateways: Record<string, { key: boolean; hmac: boolean }>;
  tracking?: Record<string, { meta: boolean; tiktok: boolean; utmify: boolean }>;
}

export interface TgMedia { url: string; type: "photo" | "video" | "audio"; /** Envio: mídias com o mesmo g saem juntas. */ g?: string }
/** Item do menu de comandos do robô. */
export interface TgCommand { command: string; description: string; action: "start" | "suporte" | "status" | "texto"; text?: string }
/** Combo "monte o seu" (Planos › Combo e bloco do Quadro): mesma regra no robô. */
export interface TgComboSettings {
  enabled?: boolean; button_text?: string; text?: string; offer_ids?: string[]; exclusive?: string[]; finish_text?: string;
  price_mode?: "pct" | "fixed"; tiers?: { min: number; pct: number }[]; prices?: { qty: number; price: number }[];
}
/** Item do menu de botões do /start: só o nome no começo; ao tocar, abre a tela dele com os planos. */
export interface TgMenuItem {
  id: string; text: string; message?: string; media?: TgMedia[]; offer_ids?: string[];
  combo?: boolean; list_plans?: boolean; color?: "primary" | "success" | "danger" | null;
}
export interface TgFlowSettings {
  combo?: TgComboSettings;
  menu?: { enabled?: boolean; items?: TgMenuItem[] };
  /** Listar os planos também no texto (padrão: só nos botões). */
  list_plans?: boolean;
  welcome_text?: string; welcome_media?: TgMedia[]; welcome_links?: { text: string; url: string }[];
  pix_text?: string; paid_text?: string;
  renew_days?: number[]; renew_text?: string; expire_text?: string; renew_discount?: number; kick_on_expire?: boolean;
  support?: string;
  /** Apagar as boas-vindas do chat depois de X horas (0 = não apaga). */
  welcome_delete_hours?: number;
  /** Grupo/canal (id de Meus grupos) que recebe o aviso de cada venda. */
  notify_group_id?: string | null;
  /** Preço único por cliente (anti-golpe de comprovante). */
  price_variation?: boolean;
  /** Botões dos planos numa 2ª mensagem. */
  welcome_split?: boolean; welcome_split_text?: string;
  /** Botão de chamada no lugar dos planos (abre os planos ou um link). */
  welcome_cta?: { text?: string; url?: string };
  /** Entrega padrão (quando o plano não libera grupo nem tem entrega própria). */
  default_delivery?: { text?: string; media?: TgMedia[] };
  pix_layout?: "passos" | "padrao" | "compacto";
  pix_qr_caption?: string; pix_copy_label?: string; pix_cta?: string; pix_check_text?: string; pix_copy_text?: string; pix_help_text?: string; pix_help_url?: string; pix_show_qr?: boolean; pix_code_separate?: boolean; pix_confirm?: boolean; pix_media?: TgMedia[]; /** Proteger tudo que o quadro manda (não encaminha, não salva, não copia). */ protect_all?: boolean; /** Menu de comandos do robô (☰ no Telegram). Vazio = padrão (/start, /suporte, /status). */ commands?: TgCommand[];
  social_proof?: { enabled?: boolean; messages?: string[] };
  renew_media?: TgMedia[]; expire_action?: "expulsar" | "manter";
  /** Cor dos botões no Telegram (primary = azul, success = verde, danger = vermelho). */
  button_colors?: Partial<Record<TgColorKey, TgButtonStyle>> & { plan?: Record<string, TgButtonStyle> };
  /** Oferta para quem está fora do Brasil. */
  intl?: { enabled?: boolean; auto?: boolean; button_text?: string; text?: string; media?: TgMedia[]; plans?: TgIntlPlan[] };
  /** Grupo/canal que recebe os avisos de erro do robô. */
  alert_group_id?: string | null;
}
export type TgButtonStyle = "primary" | "success" | "danger";
export type TgColorKey = "plans" | "cta" | "pay" | "confirm" | "accept" | "decline" | "links" | "intl";
export interface TgIntlPlan { name: string; price: number; currency: string; url: string }
export interface TgStageStats { gerados: number; pagos: number; receita: number }
export interface TgFlowStats {
  leads: number; vips: number; receita_total: number; starts: number; gerados: number; pagos: number; receita: number;
  por_etapa: Record<string, TgStageStats>; por_plano: Record<string, { vendas: number; receita: number }>;
  bump: { pedidos: number; aceitos: number; pagos: number };
}
export interface TgFlow {
  id: string; workspace_id: string; business_id: string | null; bot_id: string | null; name: string;
  settings: TgFlowSettings; is_active: boolean; created_at: string; updated_at: string; tracking_profile_id?: string | null;
}
export interface TgLead {
  id: string; workspace_id: string; bot_id: string; telegram_user_id: number; chat_id: number;
  first_name: string | null; last_name: string | null; username: string | null; start_param: string | null;
  is_blocked: boolean; total_spent: number; first_seen_at: string; last_seen_at: string;
  /** Conta de teste (o dono): PIX falso, entrega liberada, nada conta nas métricas. */
  is_test?: boolean;
}
export interface TgEvent {
  id: number; bot_id: string; lead_id: string | null; type: string; offer_id: string | null; amount: number | null; at: string;
  bot_leads?: { first_name: string | null; last_name: string | null; username: string | null } | null;
}
export interface TgMessage { id: number; lead_id: string; direction: "in" | "out"; kind: string; text: string | null; at: string }
export interface TgSummary {
  gerados: number; gerados_valor: number; pagos: number; pagos_valor: number; pendentes: number; pendentes_valor: number;
  starts: number; leads_novos: number; faturamento_total: number; por_dia: { dia: string; valor: number }[];
}
export interface TgLeadCounts { total: number; novos: number; pendentes: number; pagos: number; bloqueados: number }

export type TgStepKind = "upsell" | "downsell" | "bump" | "preview";
export interface TgFlowStep {
  id: string; workspace_id: string; flow_id: string; kind: TgStepKind; position: number; enabled: boolean; delay_min: number;
  message: string | null; media: TgMedia[]; offer_id: string | null; discount: number;
  options: { only_pix?: boolean; pix_seq?: boolean; accept_text?: string; decline_text?: string; hide_decline?: boolean; seconds?: number; button_text?: string;
    /** Order bump: etapa (inicial = planos, pack = packs) e se o inicial vale também para packs. */
    stage?: "inicial" | "pack" | "upsell" | "downsell"; all_stages?: boolean;
    /** Upsell/downsell: apagar a oferta do chat depois de X horas. */
    delete_hours?: number };
  created_at: string;
}

export type TgAudienceType = "todos" | "nao_pagaram" | "pix_pendente" | "compradores" | "ex_clientes" | "vips";
export interface TgCampaign {
  id: string; workspace_id: string; bot_id: string; name: string;
  audience: { type?: TgAudienceType; since_days?: number };
  message: { text?: string; media?: TgMedia[]; show_plans?: boolean; discount?: number };
  trigger_type: "manual" | "agendado" | "automatico"; scheduled_at: string | null;
  status: "rascunho" | "agendado" | "enviando" | "concluido" | "pausado";
  sent_count: number; total_count: number; started_at: string | null; finished_at: string | null; created_at: string;
}
export interface TgCampaignStats { enviados: number; pendentes: number; falhas: number; bloqueados: number; vendas: number; receita: number }
export interface TgGroupPost {
  id: string; workspace_id: string; vip_group_id: string; text: string | null; media: TgMedia[]; buttons: { text: string; url: string }[];
  pin: boolean; scheduled_at: string; status: "agendado" | "enviando" | "enviado" | "erro" | "cancelado"; sent_at: string | null; error: string | null; created_at: string;
}
export interface TgTrackingProfile {
  id: string; workspace_id: string; name: string; meta_pixel_id: string | null; meta_test_code: string | null; tiktok_pixel_id: string | null;
  events: { start?: boolean; pix?: boolean; paid?: boolean }; active: boolean; created_at: string;
}
export interface TgTrackingLink {
  id: string; workspace_id: string; bot_id: string | null; name: string | null; slug: string; utm: Record<string, string>; clicks: number; created_at: string;
}
export interface TgLinkStats { cliques: number; leads: number; vendas: number; receita: number }
export interface TgTrackingEvent {
  id: number; platform: "meta" | "tiktok" | "utmify"; event: "start" | "pix" | "paid"; status: "enviando" | "ok" | "erro"; response: string | null; created_at: string;
}
export interface TgWebhook {
  id: string; workspace_id: string; name: string; url: string; events: string[]; active: boolean; fail_count: number;
  last_status: number | null; last_at: string | null; created_at: string;
}
export interface TgWebhookDelivery {
  id: number; webhook_id: string; event: string; status: "pendente" | "enviando" | "ok" | "falhou"; attempts: number;
  response_code: number | null; response_body: string | null; created_at: string;
}
export interface BioLink { label: string; url: string; clicks?: number }
export interface BioPage {
  id: string; workspace_id: string; slug: string; title: string; bio: string | null; avatar_url: string | null;
  theme: { bg: string; accent: string; text: string }; links: BioLink[]; active: boolean; views: number; created_at: string;
}
