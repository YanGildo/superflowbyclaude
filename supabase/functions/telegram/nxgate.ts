// Adaptador NXGate (PIX). Documentação: https://nxgate.com.br/doc/llms-full.txt
// Todas as rotas são POST JSON com a api_key no corpo. Só status "paid" na /v2/consultar confirma o pagamento.

export type NxConfig = { apiKey: string; sandbox: boolean };
export type Charge = { externalId: string; code: string | null; status: string; raw: unknown };

const base = (c: NxConfig) => (c.sandbox ? "https://sandbox.nxgate.com.br" : "https://api.nxgate.com.br");

// deno-lint-ignore no-explicit-any
async function post(c: NxConfig, path: string, body: Record<string, unknown>, headers: Record<string, string> = {}): Promise<any> {
  const r = await fetch(base(c) + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ api_key: c.apiKey, ...body }),
  });
  const b = await r.json().catch(() => ({}));
  if (!r.ok || b?.status === "error" || b?.error) {
    throw new Error(`NXGate: ${b?.error ?? b?.message ?? `erro ${r.status}`}`);
  }
  return b;
}

// deno-lint-ignore no-explicit-any
const pixCode = (b: any): string | null => {
  const pi = b?.paymentInstruction ?? b?.payment_instruction;
  if (typeof pi === "string") return pi || null;
  return b?.paymentCode ?? pi?.pixCopyAndPaste ?? null;
};

/** Cria a cobrança PIX. magicId volta no webhook (usamos o id do pagamento no Superflow). */
export async function createCharge(c: NxConfig, p: {
  amount: number; description: string; magicId: string; webhook: string; payerName?: string;
}): Promise<Charge> {
  const b = await post(c, "/v2/cobranca", {
    valor: Number(p.amount.toFixed(2)), moeda: "BRL", metodo: "PIX",
    descricao: p.description.slice(0, 255), magic_id: p.magicId, webhook: p.webhook,
    ...(p.payerName ? { nome_pagador: p.payerName.slice(0, 255) } : {}),
  }, { "X-Idempotency-Key": crypto.randomUUID() });
  let code = pixCode(b);
  const externalId = String(b.idTransaction ?? "");
  if (!externalId) throw new Error("NXGate não devolveu o id da cobrança.");
  // "pendente": o código ainda está sendo gerado — consulta de novo em alguns segundos.
  for (let i = 0; !code && i < 3; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    code = pixCode(await post(c, "/v2/consultar", { transaction_id: externalId }));
  }
  return { externalId, code, status: String(b.status ?? "waiting"), raw: b };
}

/** Consulta o status na NXGate. true só quando a NXGate diz "paid". */
export async function isPaid(c: NxConfig, externalId: string): Promise<{ paid: boolean; raw: unknown }> {
  const b = await post(c, "/v2/consultar", { transaction_id: externalId });
  return { paid: b?.status === "paid", raw: b };
}

/** Confere a assinatura do webhook: HMAC-SHA256(segredo, timestamp + "." + corpo bruto), até 300 s de diferença. */
export async function validSignature(secret: string, timestamp: string | null, header: string | null, rawBody: string) {
  if (!timestamp || !header?.startsWith("sha256=")) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) return false;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`${timestamp}.${rawBody}`)));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
  const got = header.slice(7).toLowerCase();
  let diff = hex.length ^ got.length;
  for (let i = 0; i < Math.max(hex.length, got.length); i++) diff |= (hex.charCodeAt(i) || 0) ^ (got.charCodeAt(i) || 0);
  return diff === 0;
}

// deno-lint-ignore no-explicit-any
export function readWebhook(body: any): { externalId: string | null; magicId: string | null; event: string } {
  if (body?.type === "QR_CODE_COPY_AND_PASTE_PAID") {
    return { externalId: body?.data?.tx_id ?? null, magicId: body?.data?.magic_id ?? null, event: "paid" };
  }
  return { externalId: body?.transaction_id ?? body?.data?.tx_id ?? null, magicId: body?.data?.magic_id ?? null, event: String(body?.type ?? body?.status ?? "desconhecido") };
}
