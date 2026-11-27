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
};
export type Gateway = {
  id: string; workspace_id: string; provider: string; name: string; active: boolean;
  secret_id: string | null; webhook_secret_id: string | null; sandbox: boolean;
};

export async function loadBot(id: string): Promise<Bot | null> {
  const { data } = await db.from("bots").select("*").eq("id", id).maybeSingle();
  return (data as Bot | null) ?? null;
}
export async function loadGateway(id: string): Promise<Gateway | null> {
  const { data } = await db.from("gateways").select("*").eq("id", id).maybeSingle();
  return (data as Gateway | null) ?? null;
}
export async function botToken(bot: Bot): Promise<string> {
  const t = await readSecret(bot.token_secret_id);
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
