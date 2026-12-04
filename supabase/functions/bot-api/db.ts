// Banco com a chave de servidor (service_role). Só o necessário para robôs próprios.
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

export const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
export const db: SupabaseClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });
export const asUser = (authHeader: string) =>
  createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY") ?? "", { auth: { persistSession: false }, global: { headers: { Authorization: authHeader } } });

export type Bot = { id: string; workspace_id: string; name: string; username: string | null; token_secret_id: string | null; mode?: string };

export async function loadBot(id: string): Promise<Bot | null> {
  const { data } = await db.from("bots").select("*").eq("id", id).maybeSingle();
  return (data as Bot | null) ?? null;
}

/** Liga o lead ao link rastreado (start=c<clique> ou start=<código do link>). Igual ao do robô do Superflow. */
export async function attachOrigin(ws: string, leadId: string, param: string | null) {
  if (!param) return;
  if (/^c[0-9a-f]{32}$/.test(param)) {
    const h = param.slice(1);
    const id = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
    const { data: click } = await db.from("tracking_clicks").select("id,link_id").eq("id", id).eq("workspace_id", ws).maybeSingle();
    if (click) await db.from("bot_leads").update({ click_id: click.id, link_id: click.link_id }).eq("id", leadId).is("click_id", null);
    return;
  }
  const { data: link } = await db.from("tracking_links").select("id").eq("slug", param).eq("workspace_id", ws).maybeSingle();
  if (link) await db.from("bot_leads").update({ link_id: link.id }).eq("id", leadId).is("link_id", null);
}
