// Uma porta só para todos os gateways de PIX (NXGate, SyncPay, PushinPay, WiinPay) + troca automática quando um falha.
// Para incluir outro gateway: escrever o adaptador (criar cobrança, consultar status, ler o aviso) e registrar aqui.
import { db, readSecret, type Gateway } from "./db.ts";
import * as nx from "./nxgate.ts";
import { pushinpay, wiinpay, type TokenConfig } from "./simplepix.ts";
import * as sync from "./syncpay.ts";

export const PROVIDERS = ["nxgate", "syncpay", "pushinpay", "wiinpay"];
export type Charge = nx.Charge;
type Cfg = { kind: "nxgate"; nx: nx.NxConfig } | { kind: "syncpay"; sync: sync.SyncConfig } | { kind: "pushinpay" | "wiinpay"; tk: TokenConfig };
const SIMPLE = { pushinpay, wiinpay };

export async function configOf(g: Gateway): Promise<Cfg> {
  const secret = await readSecret(g.secret_id);
  if (!secret) throw new Error(`${g.name}: falta salvar a chave.`);
  if (g.provider === "nxgate") return { kind: "nxgate", nx: { apiKey: secret, sandbox: g.sandbox } };
  if (g.provider === "pushinpay" || g.provider === "wiinpay") return { kind: g.provider, tk: { token: secret, sandbox: g.sandbox } };
  if (g.provider === "syncpay") {
    let j: { client_id?: string; client_secret?: string } = {};
    try { j = JSON.parse(secret); } catch { /* formato inválido */ }
    if (!j.client_id || !j.client_secret) throw new Error(`${g.name}: credenciais da SyncPay incompletas.`);
    return { kind: "syncpay", sync: { gatewayId: g.id, clientId: j.client_id, clientSecret: j.client_secret } };
  }
  throw new Error(`Gateway ${g.provider} ainda não suportado.`);
}

export async function createCharge(g: Gateway, p: { amount: number; description: string; magicId: string; webhook: string; payerName?: string }): Promise<Charge> {
  const c = await configOf(g);
  if (c.kind === "nxgate") return await nx.createCharge(c.nx, p);
  if (c.kind === "syncpay") return await sync.createCharge(c.sync, p);
  return await SIMPLE[c.kind].create(c.tk, p);
}

/** Consulta o gateway. paid = true só quando o próprio gateway diz que foi pago. */
export async function check(g: Gateway, externalId: string): Promise<{ paid: boolean; raw: unknown; code: string | null }> {
  const c = await configOf(g);
  if (c.kind === "syncpay") return await sync.check(c.sync, externalId);
  if (c.kind !== "nxgate") return await SIMPLE[c.kind].check(c.tk, externalId);
  const r = await nx.isPaid(c.nx, externalId);
  // deno-lint-ignore no-explicit-any
  const raw: any = r.raw;
  const pi = raw?.payment_instruction ?? raw?.paymentInstruction;
  return { ...r, code: typeof pi === "string" ? pi || null : pi?.pixCopyAndPaste ?? raw?.paymentCode ?? null };
}

/** Testa a chave salva. */
export async function test(g: Gateway): Promise<{ ok: boolean; message: string }> {
  const c = await configOf(g);
  if (c.kind === "pushinpay" || c.kind === "wiinpay") return await SIMPLE[c.kind].test(c.tk);
  if (c.kind === "syncpay") {
    try { await sync.testAuth(c.sync); return { ok: true, message: "A SyncPay aceitou as credenciais." }; }
    catch (e) { return { ok: false, message: (e as Error).message }; }
  }
  if (c.kind !== "nxgate") throw new Error("Gateway não suportado.");
  try {
    await nx.isPaid(c.nx, "00000000-0000-0000-0000-000000000000");
    return { ok: true, message: "A NXGate respondeu com a chave salva." };
  } catch (e) {
    const m = (e as Error).message;
    // "não encontrada" significa que a chave foi aceita; qualquer outra coisa mostramos como veio.
    const accepted = /n[aã]o encontrad|not found/i.test(m);
    return { ok: accepted, message: accepted ? "Chave aceita pela NXGate." : m };
  }
}

/** Gateways que podem gerar o PIX, na ordem: o escolhido no produto/robô primeiro, depois os outros ligados por prioridade. */
export async function candidates(ws: string, preferred: (string | null | undefined)[]): Promise<Gateway[]> {
  const { data } = await db.from("gateways").select("*").eq("workspace_id", ws).eq("active", true).in("provider", PROVIDERS)
    .not("secret_id", "is", null).order("priority").order("created_at");
  const list = (data ?? []) as Gateway[];
  const first = preferred.filter(Boolean) as string[];
  return [...first.map((id) => list.find((g) => g.id === id)).filter(Boolean) as Gateway[], ...list.filter((g) => !first.includes(g.id))];
}

export async function markFailure(g: Gateway, message: string) {
  await db.from("gateways").update({ last_error: message.slice(0, 300), last_error_at: new Date().toISOString(), fail_count: (g.fail_count ?? 0) + 1 }).eq("id", g.id);
}
export async function markSuccess(g: Gateway) {
  if (g.fail_count) await db.from("gateways").update({ fail_count: 0 }).eq("id", g.id);
}

/** Tenta gerar a cobrança em cada gateway da lista até um funcionar. */
export async function chargeWithFallback(list: Gateway[], p: { amount: number; description: string; magicId: string; payerName?: string; webhookFor: (g: Gateway) => string }) {
  let last: Error | null = null;
  const tried: string[] = [];
  for (const g of list) {
    try {
      const charge = await createCharge(g, { ...p, webhook: p.webhookFor(g) });
      await markSuccess(g);
      return { gateway: g, charge, tried };
    } catch (e) {
      last = e as Error;
      tried.push(g.name);
      console.error("gateway falhou", g.name, last.message);
      await markFailure(g, last.message);
    }
  }
  throw last ?? new Error("Nenhum gateway ligado com chave salva.");
}

/** Lê o aviso (webhook) do gateway: id da cobrança, evento e se vale consultar. */
// deno-lint-ignore no-explicit-any
export function readWebhook(provider: string, body: any): { externalId: string | null; magicId: string | null; event: string; shouldCheck: boolean } {
  if (provider === "syncpay" || provider === "pushinpay" || provider === "wiinpay") {
    const w = provider === "syncpay" ? sync.readWebhook(body) : SIMPLE[provider].read(body);
    return { externalId: w.externalId, magicId: null, event: w.event, shouldCheck: !!w.externalId };
  }
  const w = nx.readWebhook(body);
  return { ...w, shouldCheck: w.event === "paid" && !!(w.externalId || w.magicId) };
}

/** Confere a assinatura do aviso. null = esse gateway não tem assinatura (a liberação depende da consulta). */
export async function verifySignature(provider: string, secret: string | null, req: Request, raw: string): Promise<boolean | null> {
  if (!secret || provider !== "nxgate") return null;
  return await nx.validSignature(secret, req.headers.get("x-nxgate-timestamp"), req.headers.get("x-nxgate-signature"), raw);
}
