// Cache de mídias no canal de notificações (igual ao "grupo de cache" da SharkBot):
// cada mídia do fluxo/quadro é enviada uma vez, como arquivo de verdade (até 50 MB), para o canal escolhido.
// O Telegram devolve um código (file_id) e o robô passa a mandar por ele: chega na hora, desde o primeiro lead.
import { botToken, db, type Bot, type Media } from "./db.ts";
import { cachedIds, fileIdOf, remember } from "./tg.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
const MAX = 50 * 1024 * 1024, PHOTO_MAX = 10 * 1024 * 1024;

/** Todas as mídias usadas no fluxo: boas-vindas, PIX, renovação, entrega, internacional, blocos do quadro, etapas e entregas dos planos. */
export async function flowMedia(flowId: string): Promise<Media[]> {
  const { data: f } = await db.from("bot_flows").select("settings").eq("id", flowId).maybeSingle();
  const s = (f?.settings ?? {}) as Any;
  const lists: Any[] = [s.welcome_media, s.pix_media, s.renew_media, s.default_delivery?.media, s.intl?.media, ...((s.board?.nodes ?? []) as Any[]).map((n) => n?.data?.media)];
  const { data: steps } = await db.from("flow_steps").select("media").eq("flow_id", flowId);
  const { data: offers } = await db.from("offers").select("delivery").eq("flow_id", flowId);
  lists.push(...(steps ?? []).map((x: Any) => x.media), ...(offers ?? []).map((o: Any) => o.delivery?.media));
  const all = lists.flat().filter((m: Any) => m?.url && /^https:\/\//.test(m.url)) as Media[];
  return [...new Map(all.map((m) => [m.url, m])).values()];
}

/** Chat do canal de notificações para este robô (o mesmo grupo, visto por esse robô) e se ele pode postar. */
async function chatFor(bot: Bot, groupId: string) {
  const { data: g } = await db.from("vip_groups").select("chat_id").eq("id", groupId).maybeSingle();
  if (!g) return null;
  const { data: mine } = await db.from("vip_groups").select("chat_id,can_post,bot_is_admin,kind").eq("bot_id", bot.id).eq("chat_id", g.chat_id).maybeSingle();
  const ok = mine && (mine.can_post || (mine.kind === "grupo" && mine.bot_is_admin));
  return ok ? Number(g.chat_id) : null;
}

const nameOf = (url: string) => { try { return decodeURIComponent(new URL(url).pathname.split("/").pop() || "midia"); } catch { return "midia"; } };

/** Manda o arquivo para o canal (upload de verdade) e devolve o file_id. */
async function upload(token: string, chatId: number, m: Media) {
  const r = await fetch(m.url);
  if (!r.ok) throw new Error(`não consegui baixar (${r.status})`);
  const blob = await r.blob();
  if (blob.size > MAX) throw new Error("acima de 50 MB");
  if (m.type === "photo" && blob.size > PHOTO_MAX) throw new Error("foto acima de 10 MB");
  const field = m.type === "video" ? "video" : m.type === "audio" ? "audio" : "photo";
  const form = new FormData();
  form.append("chat_id", String(chatId));
  form.append("caption", `CDN: ${nameOf(m.url)}`.slice(0, 1024));
  form.append("disable_notification", "true");
  form.append(field, blob, nameOf(m.url));
  const res = await fetch(`https://api.telegram.org/bot${token}/send${field[0].toUpperCase()}${field.slice(1)}`, { method: "POST", body: form });
  const b = await res.json().catch(() => ({}));
  if (!b?.ok) throw new Error(b?.description ?? `Telegram recusou (${res.status})`);
  return fileIdOf(b.result, field);
}

export type CacheResult = { enviadas: number; ja_estavam: number; falhas: string[]; sem_permissao: string[]; total: number; faltam: number; robos: number };

/** Leva as mídias do fluxo para o cache de cada robô do fluxo. budget = máximo de envios agora (0 = só conta o que falta). force = ignora a pausa de quem falhou. */
export async function cacheFlow(flowId: string, budget = 4, force = false): Promise<CacheResult> {
  const out: CacheResult = { enviadas: 0, ja_estavam: 0, falhas: [], sem_permissao: [], total: 0, faltam: 0, robos: 0 };
  const { data: f } = await db.from("bot_flows").select("settings").eq("id", flowId).maybeSingle();
  const groupId = (f?.settings as Any)?.notify_group_id as string | undefined;
  if (!groupId) return out;
  const media = await flowMedia(flowId);
  out.total = media.length;
  const { data: bots } = await db.from("bots").select("*").eq("default_flow_id", flowId).not("token_secret_id", "is", null);
  for (const bot of (bots ?? []) as Bot[]) {
    const chat = await chatFor(bot, groupId);
    if (!chat) { out.sem_permissao.push(bot.username ? `@${bot.username}` : bot.name); continue; }
    const token = await botToken(bot);
    const key = token.split(":")[0];
    const have = await cachedIds(key, media.map((m) => m.url));
    out.robos++;
    for (const m of media) {
      if (have.has(m.url)) { out.ja_estavam++; continue; }
      if (out.enviadas >= budget) { out.faltam++; continue; }
      if (!force) {
        const { data: ok } = await db.rpc("rate_ok", { _key: `cache:${key}:${m.url}`.slice(0, 200), _max: 1, _secs: 21600 });
        if (ok === false) { out.faltam++; continue; }
      }
      try {
        await remember(key, m.url, await upload(token, chat, m));
        out.enviadas++;
      } catch (e) {
        out.faltam++;
        out.falhas.push(`${nameOf(m.url)}: ${(e as Error).message}`);
      }
    }
  }
  return out;
}

/** Agendador: a cada minuto leva até 4 mídias novas para o cache (de todos os fluxos com canal de notificações). */
export async function runMediaCache() {
  const { data: flows } = await db.from("bot_flows").select("id,settings").not("settings->>notify_group_id", "is", null).limit(50);
  let budget = 4, sent = 0;
  for (const f of (flows ?? []) as Any[]) {
    if (budget <= 0) break;
    const r = await cacheFlow(f.id, budget).catch(() => null);
    if (r) { sent += r.enviadas; budget -= r.enviadas; }
  }
  return sent;
}
