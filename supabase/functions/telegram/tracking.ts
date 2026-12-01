// Rastreamento de conversões: Meta (API de Conversões), TikTok (Events API) e UTMify.
// Eventos: start (entrou no robô) · pix (gerou o PIX) · paid (pagamento confirmado pelo gateway).
// Cada evento vai uma vez só por plataforma (tabela tracking_events com chave única). Roda em segundo plano.
import { db, readSecret, type Bot } from "./db.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
export type TrackKind = "start" | "pix" | "paid";
type Ctx = { bot: Bot; leadId: string | null; payment?: { id: string; amount: number } | null; label?: string };

const META: Record<TrackKind, string> = { start: "Lead", pix: "InitiateCheckout", paid: "Purchase" };
const TIKTOK: Record<TrackKind, string> = { start: "Contact", pix: "InitiateCheckout", paid: "CompletePayment" };

async function sha(v: string | null | undefined) {
  const s = String(v ?? "").trim().toLowerCase();
  if (!s) return undefined;
  const b = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const utc = (iso: string | null | undefined) => (iso ? new Date(iso).toISOString().slice(0, 19).replace("T", " ") : null);

async function profileOf(bot: Bot) {
  if (!bot.default_flow_id) return null;
  const { data: f } = await db.from("bot_flows").select("tracking_profile_id").eq("id", bot.default_flow_id).maybeSingle();
  if (!f?.tracking_profile_id) return null;
  const { data } = await db.from("tracking_profiles").select("*").eq("id", f.tracking_profile_id).eq("active", true).maybeSingle();
  return data as Any;
}

async function leadData(leadId: string | null) {
  if (!leadId) return { lead: null, click: null };
  const { data: lead } = await db.from("bot_leads").select("id,telegram_user_id,first_name,last_name,username,click_id,start_param").eq("id", leadId).maybeSingle();
  const { data: click } = lead?.click_id ? await db.from("tracking_clicks").select("params,ip,user_agent,created_at").eq("id", lead.click_id).maybeSingle() : { data: null };
  return { lead: lead as Any, click: click as Any };
}

async function paymentData(id: string | undefined) {
  if (!id) return null;
  const { data } = await db.from("payments").select("id,amount,fee,status,created_at,paid_at,offer_id,offers(name)").eq("id", id).maybeSingle();
  return data as Any;
}

/** Reserva o envio (uma vez por plataforma/evento). null = já foi mandado antes. */
async function reserve(ws: string, profile: string, platform: string, kind: TrackKind, key: string, leadId: string | null, paymentId: string | null) {
  const { data, error } = await db.from("tracking_events").insert({ workspace_id: ws, profile_id: profile, platform, event: kind, event_key: `${kind}:${key}`, lead_id: leadId, payment_id: paymentId }).select("id").maybeSingle();
  return error ? null : (data?.id as number);
}
async function finish(id: number, ok: boolean, response: string) {
  await db.from("tracking_events").update({ status: ok ? "ok" : "erro", response: response.slice(0, 500) }).eq("id", id);
}

async function post(url: string, body: unknown, headers: Record<string, string> = {}) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
  const text = await r.text();
  return { ok: r.ok, status: r.status, text };
}

async function sendMeta(tp: Any, token: string, kind: TrackKind, eventId: string, d: Any) {
  const p = d.click?.params ?? {};
  const clickMs = d.click?.created_at ? new Date(d.click.created_at).getTime() : Date.now();
  const user: Any = {
    external_id: [await sha(String(d.lead?.telegram_user_id ?? ""))].filter(Boolean),
    fn: [await sha(d.lead?.first_name)].filter(Boolean), ln: [await sha(d.lead?.last_name)].filter(Boolean),
    client_ip_address: d.click?.ip || undefined, client_user_agent: d.click?.user_agent || undefined,
    fbc: p.fbc || (p.fbclid ? `fb.1.${clickMs}.${p.fbclid}` : undefined), fbp: p.fbp || undefined,
  };
  const ev: Any = {
    event_name: META[kind], event_time: Math.floor(Date.now() / 1000), event_id: eventId,
    action_source: user.client_user_agent ? "website" : "chat", event_source_url: p.page || undefined, user_data: user,
  };
  if (d.pay) ev.custom_data = { currency: "BRL", value: Number(d.pay.amount), content_name: d.pay.offers?.name ?? undefined, content_ids: d.pay.offer_id ? [d.pay.offer_id] : undefined, order_id: d.pay.id };
  const r = await post(`https://graph.facebook.com/v21.0/${encodeURIComponent(tp.meta_pixel_id)}/events`, { data: [ev], access_token: token, ...(tp.meta_test_code ? { test_event_code: tp.meta_test_code } : {}) });
  return { ok: r.ok, text: `${r.status} ${r.text}` };
}

async function sendTikTok(tp: Any, token: string, kind: TrackKind, eventId: string, d: Any) {
  const p = d.click?.params ?? {};
  const ev: Any = {
    event: TIKTOK[kind], event_time: Math.floor(Date.now() / 1000), event_id: eventId,
    user: { external_id: await sha(String(d.lead?.telegram_user_id ?? "")), ttclid: p.ttclid || undefined, ttp: p.ttp || undefined, ip: d.click?.ip || undefined, user_agent: d.click?.user_agent || undefined },
    ...(p.page ? { page: { url: p.page } } : {}),
  };
  if (d.pay) ev.properties = { currency: "BRL", value: Number(d.pay.amount), content_type: "product", contents: [{ content_id: d.pay.offer_id ?? d.pay.id, content_name: d.pay.offers?.name ?? "Produto", price: Number(d.pay.amount), quantity: 1 }] };
  const r = await post("https://business-api.tiktok.com/open_api/v1.3/event/track/", { event_source: "web", event_source_id: tp.tiktok_pixel_id, data: [ev] }, { "Access-Token": token });
  let code = -1; try { code = JSON.parse(r.text)?.code ?? -1; } catch { /* resposta não-JSON */ }
  return { ok: r.ok && code === 0, text: `${r.status} ${r.text}` };
}

async function sendUtmify(token: string, kind: TrackKind, d: Any) {
  const p = d.click?.params ?? {};
  const pay = d.pay;
  const cents = Math.round(Number(pay.amount) * 100), fee = Math.round(Number(pay.fee ?? 0) * 100);
  const name = [d.lead?.first_name, d.lead?.last_name].filter(Boolean).join(" ") || d.lead?.username || "Cliente Telegram";
  const body = {
    orderId: pay.id, platform: "Superflow", paymentMethod: "pix", status: kind === "paid" ? "paid" : "waiting_payment",
    createdAt: utc(pay.created_at), approvedDate: kind === "paid" ? utc(pay.paid_at ?? new Date().toISOString()) : null, refundedAt: null,
    // O Telegram não informa e-mail: usamos um endereço técnico com o id do usuário (domínio reservado, nunca recebe e-mail).
    customer: { name, email: `tg${d.lead?.telegram_user_id ?? "0"}@telegram.invalid`, phone: null, document: null, country: "BR", ip: d.click?.ip || undefined },
    products: [{ id: pay.offer_id ?? pay.id, name: pay.offers?.name ?? "Produto", planId: null, planName: null, quantity: 1, priceInCents: cents }],
    trackingParameters: { src: p.src ?? null, sck: p.sck ?? null, utm_source: p.utm_source ?? null, utm_campaign: p.utm_campaign ?? null, utm_medium: p.utm_medium ?? null, utm_content: p.utm_content ?? null, utm_term: p.utm_term ?? null },
    commission: { totalPriceInCents: cents, gatewayFeeInCents: fee, userCommissionInCents: Math.max(0, cents - fee), currency: "BRL" },
  };
  const r = await post("https://api.utmify.com.br/api-credentials/orders", body, { "x-api-token": token });
  return { ok: r.ok, text: `${r.status} ${r.text}` };
}

async function run(kind: TrackKind, c: Ctx) {
  const tp = await profileOf(c.bot);
  if (!tp || tp.events?.[kind] === false) return;
  const [ld, pay] = await Promise.all([leadData(c.leadId), paymentData(c.payment?.id)]);
  const d = { ...ld, pay };
  const key = kind === "start" ? c.leadId ?? "" : c.payment?.id ?? "";
  if (!key) return;
  const eventId = `${kind}_${key}`;
  const jobs: { platform: string; go: () => Promise<{ ok: boolean; text: string }> }[] = [];
  if (tp.meta_pixel_id && tp.meta_token_secret_id) jobs.push({ platform: "meta", go: async () => sendMeta(tp, (await readSecret(tp.meta_token_secret_id))!, kind, eventId, d) });
  if (tp.tiktok_pixel_id && tp.tiktok_token_secret_id) jobs.push({ platform: "tiktok", go: async () => sendTikTok(tp, (await readSecret(tp.tiktok_token_secret_id))!, kind, eventId, d) });
  if (tp.utmify_token_secret_id && kind !== "start" && pay) jobs.push({ platform: "utmify", go: async () => sendUtmify((await readSecret(tp.utmify_token_secret_id))!, kind, d) });
  await Promise.all(jobs.map(async (j) => {
    const id = await reserve(c.bot.workspace_id, tp.id, j.platform, kind, key, c.leadId, c.payment?.id ?? null);
    if (!id) return;
    try { const r = await j.go(); await finish(id, r.ok, r.text); }
    catch (e) { await finish(id, false, (e as Error).message); }
  }));
}

/** Manda o evento para as plataformas do perfil de rastreamento do fluxo. Nunca atrapalha a venda se falhar. */
export async function track(kind: TrackKind, c: Ctx) {
  const work = run(kind, c).catch((e) => console.error("rastreio", (e as Error).message));
  const rt = (globalThis as Any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(work); else await work;
}

/** Liga o lead ao link rastreado (start=c<clique> ou start=<código do link>). */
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
