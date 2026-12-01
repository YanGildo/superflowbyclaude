// Webhook do gateway (NXGate, SyncPay): /telegram/pay/<gateway_id>
// Confere a assinatura (se o segredo HMAC estiver salvo), registra o aviso uma vez só e SEMPRE confirma
// na API do gateway antes de liberar.
import { db, loadGateway, readSecret } from "./db.ts";
import { confirmAndDeliver, type Payment } from "./deliver.ts";
import { readWebhook, verifySignature } from "./gateways.ts";

const ok = (msg = "ok") => new Response(msg, { status: 200 });

export async function handlePay(req: Request, gatewayId: string): Promise<Response> {
  const raw = await req.text();
  const gw = await loadGateway(gatewayId);
  if (!gw) return new Response("gateway desconhecido", { status: 404 });
  const hmac = await readSecret(gw.webhook_secret_id);
  const signed = await verifySignature(gw.provider, hmac, req, raw);
  if (signed === false) return new Response("assinatura inválida", { status: 401 });

  // deno-lint-ignore no-explicit-any
  let body: any; try { body = JSON.parse(raw); } catch { return new Response("json inválido", { status: 400 }); }
  const w = readWebhook(gw.provider, body);
  const delivery = `${w.externalId ?? "?"}:${w.event}`;
  let { data: ev, error } = await db.from("payment_events").insert({
    workspace_id: gw.workspace_id, gateway_id: gw.id, delivery_id: delivery, external_id: w.externalId,
    event: w.event, signature_ok: signed, payload: body,
  }).select("id").maybeSingle();
  if (error) {
    // Mesmo aviso de novo. Se da primeira vez já foi resolvido, ignora; se o banco ainda não tinha confirmado, consulta de novo.
    const { data: prev } = await db.from("payment_events").select("id,status").eq("gateway_id", gw.id).eq("delivery_id", delivery).maybeSingle();
    if (!prev || !["nao_confirmado", "recebido"].includes(String(prev.status)) && !String(prev.status).startsWith("erro")) return ok("repetido");
    ev = { id: prev.id }; error = null;
  }
  if (!w.shouldCheck) {
    await db.from("payment_events").update({ status: "ignorado" }).eq("id", ev?.id);
    return ok();
  }
  let q = db.from("payments").select("*").eq("gateway_id", gw.id);
  q = w.externalId ? q.eq("external_id", w.externalId) : q.eq("id", w.magicId);
  const { data: p } = await q.maybeSingle();
  if (!p) {
    await db.from("payment_events").update({ status: "sem_pedido" }).eq("id", ev?.id);
    return ok();
  }
  const work = (async () => {
    try {
      let r = await confirmAndDeliver(p as Payment, { resend: false, raw: body });
      // O aviso pode chegar um instante antes da consulta mostrar "paid": tenta mais 2 vezes.
      for (let i = 0; r === "aguardando" && i < 2; i++) {
        await new Promise((res) => setTimeout(res, 3000));
        r = await confirmAndDeliver(p as Payment, { resend: false, raw: body });
      }
      await db.from("payment_events").update({ status: r === "aguardando" ? "nao_confirmado" : r, payment_id: p.id }).eq("id", ev?.id);
    } catch (e) {
      await db.from("payment_events").update({ status: `erro: ${(e as Error).message}`.slice(0, 300), payment_id: p.id }).eq("id", ev?.id);
    }
  })();
  // Responde rápido (a NXGate espera até 12 s e não reenvia); o resto termina em segundo plano.
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(work); else await work;
  return ok();
}
