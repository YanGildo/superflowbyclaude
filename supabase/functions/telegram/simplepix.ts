// Adaptadores de gateways de PIX que usam um token só: PushinPay e WiinPay (BETA).
// Em todos, o aviso (webhook) só serve de gatilho: a liberação SEMPRE depende da consulta do status direto na API.
import type { Charge } from "./nxgate.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
export type TokenConfig = { token: string; sandbox: boolean };
type ChargeIn = { amount: number; description: string; webhook: string; payerName?: string };

// deno-lint-ignore no-explicit-any
async function call(name: string, url: string, init: RequestInit): Promise<any> {
  const r = await fetch(url, { ...init, headers: { Accept: "application/json", "Content-Type": "application/json", ...(init.headers ?? {}) } });
  const b = await r.json().catch(() => ({}));
  if (!r.ok || b?.error) {
    const why = b?.message ?? b?.error ?? b?.errors?.[0]?.message ?? `erro ${r.status}`;
    const ip = r.status === 403 || /ip/i.test(String(why)) ? ` (confira se o IP está liberado no painel da ${name})` : "";
    throw new Error(`${name}: ${typeof why === "string" ? why : JSON.stringify(why)}${ip}`);
  }
  return b;
}
const first = (...v: unknown[]) => v.find((x) => x != null && x !== "") as Any;

// ─── PushinPay · doc.pushinpay.com.br ──────────────────────────────────────────────────────────────
// POST /api/pix/cashIn {value (centavos, mín. 50), webhook_url} → {id, qr_code, status}
// GET  /api/transactions/{id} → {status: created | paid | expired}
const pushBase = (c: TokenConfig) => (c.sandbox ? "https://api-sandbox.pushinpay.com.br/api" : "https://api.pushinpay.com.br/api");
const pushAuth = (c: TokenConfig) => ({ Authorization: `Bearer ${c.token}` });

export const pushinpay = {
  async create(c: TokenConfig, p: ChargeIn): Promise<Charge> {
    const cents = Math.round(p.amount * 100);
    if (cents < 50) throw new Error("PushinPay: valor mínimo é R$ 0,50.");
    const b = await call("PushinPay", `${pushBase(c)}/pix/cashIn`, { method: "POST", headers: pushAuth(c), body: JSON.stringify({ value: cents, webhook_url: p.webhook }) });
    if (!b?.id) throw new Error("PushinPay não devolveu o id da cobrança.");
    return { externalId: String(b.id), code: b.qr_code ?? null, status: String(b.status ?? "created"), raw: b };
  },
  async check(c: TokenConfig, id: string) {
    const b = await call("PushinPay", `${pushBase(c)}/transactions/${encodeURIComponent(id)}`, { method: "GET", headers: pushAuth(c) });
    return { paid: String(b?.status ?? "").toLowerCase() === "paid", raw: b, code: b?.qr_code ?? null };
  },
  async test(c: TokenConfig) {
    // Consulta uma transação que não existe: token aceito responde "não encontrada"; token errado, "não autorizado".
    try { await this.check(c, "00000000-0000-0000-0000-000000000000"); return { ok: true, message: "A PushinPay respondeu com o token salvo." }; }
    catch (e) {
      const m = (e as Error).message;
      const accepted = /n[aã]o encontrad|not found|404/i.test(m);
      return { ok: accepted, message: accepted ? "Token aceito pela PushinPay." : m };
    }
  },
  read(body: Any) {
    const id = first(body?.id, body?.transaction_id, body?.data?.id);
    return { externalId: id ? String(id) : null, event: String(first(body?.status, "notificacao")).toLowerCase() };
  },
};

// ─── WiinPay (BETA) · api-v2.wiinpay.com.br ───────────────────────────────────────────────────────
// POST /payment/create {api_key, value (reais, mín. R$ 3), name, email, description, webhook_url, metadata}
// GET  /payment/list/{id} (Authorization: Bearer <api_key>) → data.payment.status = "PAID"
// A WiinPay não tem documentação pública completa: os nomes dos campos da resposta são lidos de forma flexível.
const WIIN = "https://api-v2.wiinpay.com.br";

export const wiinpay = {
  async create(c: TokenConfig, p: ChargeIn): Promise<Charge> {
    if (p.amount < 3) throw new Error("WiinPay: valor mínimo é R$ 3,00.");
    const b = await call("WiinPay", `${WIIN}/payment/create`, {
      method: "POST",
      body: JSON.stringify({
        api_key: c.token, value: Number(p.amount.toFixed(2)), name: (p.payerName || "Cliente Telegram").slice(0, 80),
        // O Telegram não informa e-mail: usamos um endereço de exemplo (domínio reservado, nunca recebe e-mail).
        email: `cliente${Date.now()}@example.com`, description: p.description.slice(0, 120), webhook_url: p.webhook, metadata: { origem: "superflow" },
      }),
    });
    const d = b?.data ?? b;
    const id = first(d?.paymentId, d?.payment_id, d?.id, d?.payment?.id, b?.paymentId, b?.id);
    if (!id) throw new Error("WiinPay não devolveu o id da cobrança.");
    const code = first(d?.qr_code, d?.qrCode, d?.pix_code, d?.pixCode, d?.copy_paste, d?.brcode, d?.payment?.qr_code, b?.qr_code) ?? null;
    return { externalId: String(id), code: typeof code === "string" ? code : null, status: "waiting", raw: b };
  },
  async check(c: TokenConfig, id: string) {
    const b = await call("WiinPay", `${WIIN}/payment/list/${encodeURIComponent(id)}`, { method: "GET", headers: { Authorization: `Bearer ${c.token}` } });
    const pay = b?.data?.payment ?? b?.data ?? b;
    const st = String(first(pay?.status, b?.status, "")).toUpperCase();
    return { paid: ["PAID", "APPROVED", "COMPLETED"].includes(st), raw: b, code: first(pay?.qr_code, pay?.qrCode) ?? null };
  },
  async test(c: TokenConfig) {
    try { await this.check(c, "pay_teste_superflow"); return { ok: true, message: "A WiinPay respondeu com a chave salva." }; }
    catch (e) {
      const m = (e as Error).message;
      const accepted = /n[aã]o encontrad|not found|404/i.test(m);
      return { ok: accepted, message: accepted ? "Chave aceita pela WiinPay." : m };
    }
  },
  read(body: Any) {
    const d = body?.data ?? body;
    const id = first(d?.payment_id, d?.paymentId, d?.id, d?.payment?.id, body?.payment_id);
    return { externalId: id ? String(id) : null, event: String(first(d?.status, body?.status, "notificacao")).toLowerCase() };
  },
};
