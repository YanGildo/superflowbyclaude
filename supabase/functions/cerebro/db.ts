// Segundo cérebro · banco, cofre, Telegram e datas (fuso de São Paulo).
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

export const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
export const db: SupabaseClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", {
  auth: { persistSession: false },
});
/** Cliente "como a pessoa logada" (respeita as permissões dela). */
export const asUser = (auth: string) => createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY") ?? "", {
  auth: { persistSession: false }, global: { headers: { Authorization: auth } },
});

// deno-lint-ignore no-explicit-any
export type Any = any;

export type Brain = {
  id: string; user_id: string; workspace_id: string; business_id: string | null; username: string | null;
  telegram_bot_id: number | null; token_secret_id: string | null; tg_user_id: number | null; chat_id: number | null;
  link_code: string | null; link_expires_at: string | null; summary_on: boolean; summary_hour: number;
  last_summary_on: string | null; last_update_id: number; state: State;
  ai_key_secret_id: string | null; ai_on: boolean; ai_cap_brl: number; ai_month: string | null; ai_cost_brl: number; ai_cap_warned: string | null;
};
/** O que o robô está esperando da pessoa (fluxo de botões). */
export type State = { wait?: "nota" | "tarefa" | "lembrete" | "quando" | "gasto" | "ia"; draft?: Record<string, Any> };

export async function loadBrain(id: string): Promise<Brain | null> {
  const { data } = await db.from("brain_bots").select("*").eq("id", id).maybeSingle();
  return (data as Brain | null) ?? null;
}

export async function brainToken(b: Brain): Promise<string> {
  if (!b.token_secret_id) throw new Error("Robô sem token salvo.");
  const { data, error } = await db.rpc("tg_read_secret", { _secret: b.token_secret_id });
  if (error || !data) throw new Error("Não consegui ler o token do cofre.");
  return String(data);
}

export async function webhookSecret(botId: string): Promise<string> {
  const { data } = await db.from("brain_secrets").select("webhook_secret").eq("bot_id", botId).maybeSingle();
  if (data?.webhook_secret) return String(data.webhook_secret);
  const { data: row, error } = await db.from("brain_secrets").insert({ bot_id: botId }).select("webhook_secret").single();
  if (error) throw new Error(error.message);
  return String(row.webhook_secret);
}

export const setState = (id: string, state: State) => db.from("brain_bots").update({ state, updated_at: new Date().toISOString() }).eq("id", id);

/** Compara dois textos sem vazar tempo. */
export function sameText(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

// ── Telegram ──
export async function tg<T = Any>(token: string, method: string, payload: Record<string, unknown> = {}): Promise<T> {
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
  const b = await r.json().catch(() => ({}));
  if (!b?.ok) throw new Error(b?.description ?? `Telegram ${method} falhou (${r.status})`);
  return b.result as T;
}

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const brl = (n: number) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Teclado fixo com os 6 botões (fica embaixo do campo de mensagem). */
export const MENU = {
  keyboard: [
    [{ text: "📝 Anotação" }, { text: "✅ Tarefa" }],
    [{ text: "⏰ Lembrete" }, { text: "💸 Gasto" }],
    [{ text: "📅 Agenda de hoje" }, { text: "📋 Pendentes" }],
  ],
  resize_keyboard: true, is_persistent: true,
};

export const COMMANDS = [
  { command: "start", description: "Mostrar os botões" },
  { command: "agenda", description: "Agenda de hoje" },
  { command: "pendentes", description: "O que está pendente" },
  { command: "cancelar", description: "Cancelar o que estava fazendo" },
];

// ── Datas no fuso de São Paulo (sem horário de verão desde 2019: UTC-3) ──
const TZ = "America/Sao_Paulo";
export const OFFSET = "-03:00";

/** Data (yyyy-mm-dd), hora e minuto de agora em São Paulo. */
export function spNow(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), minute: Number(p.minute) };
}
export const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** Instante (ISO) de uma data + hora de São Paulo. */
export const spAt = (date: string, h: number, m = 0) => new Date(`${date}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00${OFFSET}`).toISOString();
export const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
export const ddmm = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit" });
