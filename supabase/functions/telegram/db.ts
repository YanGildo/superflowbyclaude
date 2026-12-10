// Acesso ao banco com a chave de servidor (service_role) e leitura de segredos do cofre (Vault).
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

export const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
export const db: SupabaseClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", {
  auth: { persistSession: false },
});

/** Cliente "como a pessoa logada" (respeita as permissões dela). */
export const asUser = (authHeader: string) =>
  createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY") ?? "", {
    auth: { persistSession: false },
    global: { headers: { Authorization: authHeader } },
  });

export async function readSecret(id: string | null | undefined): Promise<string | null> {
  if (!id) return null;
  const { data, error } = await db.rpc("tg_read_secret", { _secret: id });
  if (error) throw new Error(error.message);
  return (data as string | null) ?? null;
}

export type Bot = {
  id: string; workspace_id: string; business_id: string | null; name: string; username: string | null;
  telegram_bot_id: number | null; token_secret_id: string | null; welcome_text: string | null; gateway_id: string | null;
  default_flow_id: string | null;
  /** "ativo" = o Superflow responde; "registro" = só guardado aqui, o robô continua em outro sistema (ex.: SharkBot). */
  /** "externo" = robô próprio feito fora do Superflow; só manda dados pela chave de integração. */
  mode?: "ativo" | "registro" | "externo";
};
export type Gateway = {
  id: string; workspace_id: string; provider: string; name: string; active: boolean;
  secret_id: string | null; webhook_secret_id: string | null; sandbox: boolean; priority?: number; fail_count?: number;
};

// ── Velocidade: memória curta por instância da função ──
// Cada consulta ao banco leva ~50–150 ms. No /start e nos cliques, robô, token, fluxo, planos e etapas
// vêm desta memória (vale alguns segundos), então a resposta sai sem esperar o banco.
const memo = new Map<string, { at: number; v: unknown }>();
const loading = new Map<string, Promise<unknown>>();
/**
 * Memória "guardada no robô": depois da 1ª leitura, responde sempre na hora com o que tem e, se passou do prazo,
 * atualiza em segundo plano (a mudança no Quadro chega na interação seguinte, sem ninguém esperar o banco).
 */
export async function cached<T>(key: string, ms: number, fn: () => Promise<T>): Promise<T> {
  const load = () => {
    let p = loading.get(key) as Promise<T> | undefined;
    if (!p) {
      p = fn().then((v) => { if (v != null) memo.set(key, { at: Date.now(), v }); return v; }).finally(() => loading.delete(key));
      loading.set(key, p);
    }
    return p;
  };
  const hit = memo.get(key);
  if (!hit) {
    const v = await load();
    if (memo.size > 2000) memo.delete(memo.keys().next().value as string);
    return v;
  }
  if (Date.now() - hit.at >= ms) later(load());
  return hit.v as T;
}
export const forget = (key: string) => memo.delete(key);

/** Roda depois de responder (registro, contadores): a pessoa não espera por isso. */
export function later(p: Promise<unknown>) {
  const q = p.catch((e) => console.error("depois", (e as Error).message));
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(q);
  return q;
}

export async function loadBot(id: string): Promise<Bot | null> {
  const { data } = await db.from("bots").select("*").eq("id", id).maybeSingle();
  return (data as Bot | null) ?? null;
}
export async function loadGateway(id: string): Promise<Gateway | null> {
  const { data } = await db.from("gateways").select("*").eq("id", id).maybeSingle();
  return (data as Gateway | null) ?? null;
}
export async function botToken(bot: Bot): Promise<string> {
  const t = await cached(`tok:${bot.token_secret_id}`, 300_000, () => readSecret(bot.token_secret_id));
  if (!t) throw new Error("Bot sem token salvo.");
  return t;
}
export async function webhookSecret(botId: string): Promise<string> {
  const { data } = await db.from("bot_secrets").select("webhook_secret").eq("bot_id", botId).maybeSingle();
  if (data?.webhook_secret) return data.webhook_secret as string;
  const { data: row, error } = await db.from("bot_secrets").insert({ bot_id: botId }).select("webhook_secret").single();
  if (error) throw new Error(error.message);
  return row.webhook_secret as string;
}

/** Compara dois textos sem vazar tempo (evita adivinhar o segredo aos poucos). */
export function sameText(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** Configurações do fluxo (tudo opcional; o que faltar usa o padrão). */
export type Media = { url: string; type: "photo" | "video" | "audio"; g?: string };
export type FlowSettings = {
  /** Combo "monte o seu" do formulário (Planos › Combo). Mesma regra do bloco do Quadro. */
  combo?: import("./combo.ts").ComboCfg & { enabled?: boolean; button_text?: string };
  /** Menu de botões no /start (nome do VIP, sem preço); cada botão abre a sua tela com os planos dele. */
  /** Listar os planos também no texto (padrão: só nos botões). */
  list_plans?: boolean;
  menu?: { enabled?: boolean; items?: import("./menu.ts").MenuItem[] };
  welcome_text?: string; welcome_media?: Media[]; welcome_links?: { text: string; url: string }[];
  pix_text?: string; paid_text?: string;
  renew_days?: number[]; renew_text?: string; expire_text?: string; renew_discount?: number; kick_on_expire?: boolean;
  support?: string;
  /** Apagar as boas-vindas do chat depois de X horas (0 = não apaga; máx. 48). */
  welcome_delete_hours?: number;
  /** Grupo/canal (vip_groups.id) que recebe o aviso de cada venda. */
  notify_group_id?: string | null;
  /** Preço único por cliente (soma alguns centavos fixos por lead), contra golpe de comprovante. */
  price_variation?: boolean;
  /** Botões dos planos numa 2ª mensagem (depois do texto de boas-vindas). */
  welcome_split?: boolean; welcome_split_text?: string;
  /** Botão de chamada: em vez dos planos, mostra 1 botão; ao tocar, abre os planos (ou um link). */
  welcome_cta?: { text?: string; url?: string };
  /** Entrega padrão: usada quando o plano não libera grupo nem tem entrega própria. */
  default_delivery?: { text?: string; media?: Media[] };
  /** Pagamento: layout compacto (QR + código numa mensagem só), sem QR, código separado, confirmar plano antes do PIX, mídias do PIX. */
  /** "passos" (padrão, igual à SharkBot): QR → como pagar → "copie o código" → código → botões. */
  pix_layout?: "passos" | "padrao" | "compacto";
  pix_qr_caption?: string; pix_copy_label?: string; pix_cta?: string; pix_check_text?: string; pix_copy_text?: string; pix_help_text?: string; pix_help_url?: string; pix_show_qr?: boolean; pix_code_separate?: boolean; pix_confirm?: boolean; pix_media?: Media[]; /** Proteger tudo que o quadro manda (não encaminha, não salva, não copia). */ protect_all?: boolean;
  /** Prova social: depois do PIX, manda uma destas mensagens (sorteada). */
  social_proof?: { enabled?: boolean; messages?: string[] };
  /** Assinatura: mídias no aviso de renovação; ao vencer: "expulsar" (tira do grupo) ou "manter" (só marca como vencido). */
  renew_media?: Media[]; expire_action?: "expulsar" | "manter";
  /** Cor dos botões (Telegram: primary = azul, success = verde, danger = vermelho). plan = cor de cada plano (id → cor). */
  button_colors?: Partial<Record<ColorKey, Style>> & { plan?: Record<string, Style> };
  /** Oferta para quem está fora do Brasil: botão no /start (e automático para Telegram em outro idioma), texto e planos com link de pagamento. */
  intl?: { enabled?: boolean; auto?: boolean; button_text?: string; text?: string; media?: Media[]; plans?: { name: string; price: number; currency: string; url: string }[] };
  /** Grupo/canal (vip_groups.id) que recebe os avisos de erro do robô. */
  alert_group_id?: string | null;
};
export type Style = "primary" | "success" | "danger";
export type ColorKey = "plans" | "cta" | "pay" | "confirm" | "accept" | "decline" | "links" | "intl";
/** Põe a cor no botão (se tiver). */
export const paint = <T extends Record<string, unknown>>(b: T, s?: Style | null) => (s ? { ...b, style: s } : b);
export const colorOf = (flow: { settings: FlowSettings } | null | undefined, key: ColorKey) => flow?.settings.button_colors?.[key] ?? null;
export type Flow = { id: string; name: string; settings: FlowSettings };

export async function loadFlow(bot: Bot & { default_flow_id?: string | null }): Promise<Flow | null> {
  if (!bot.default_flow_id) return null;
  const id = bot.default_flow_id;
  return await cached(`flow:${id}`, 15_000, async () => {
    const { data } = await db.from("bot_flows").select("id,name,settings").eq("id", id).maybeSingle();
    return (data as Flow | null) ?? null;
  });
}

/** Guarda na conversa do lead o que o bot mandou ou recebeu (aparece em Clientes › conversa). */
export async function logMessage(ws: string, leadId: string | null | undefined, direction: "in" | "out", text: string | null, kind = "text", payload?: unknown) {
  if (!leadId) return;
  // Não segura a resposta: grava em segundo plano.
  later((async () => { await db.from("bot_messages").insert({ workspace_id: ws, lead_id: leadId, direction, kind, text: text?.slice(0, 4000) ?? null, payload: payload ?? null }); })());
}

/** Troca {nome}, {plano}, {valor}... pelo valor de verdade. */
export function fill(text: string, vars: Record<string, string>) {
  const h = Number(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hour12: false }));
  const all: Record<string, string> = { saudacao: h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite", ...vars };
  return text.replace(/\{([\w.]+)\}/g, (m, k) => (k in all ? all[k] : m));
}
