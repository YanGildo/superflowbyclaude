// Adaptador SyncPay (PIX) — BETA.
// Base: https://api.syncpayments.com.br  ·  token em /api/partner/v1/auth-token (vale ~1 h)
// Cobrança: POST /api/partner/v1/cash-in  ·  Status: GET /api/partner/v1/transaction/<identifier>
// A SyncPay não documenta assinatura no webhook: por isso o aviso só serve de gatilho e a liberação
// SEMPRE depende da consulta do status direto na API (igual ao "Já paguei").
import type { Charge } from "./nxgate.ts";

export type SyncConfig = { gatewayId: string; clientId: string; clientSecret: string };
const BASE = "https://api.syncpayments.com.br";
const PAID = new Set(["paid", "completed", "approved", "confirmed", "success", "succeeded", "pago", "aprovado", "concluido"]);
const tokens = new Map<string, { token: string; exp: number }>();

// deno-lint-ignore no-explicit-any
async function call(path: string, init: RequestInit): Promise<any> {
  const r = await fetch(BASE + path, init);
  const b = await r.json().catch(() => ({}));
  if (!r.ok || b?.error) {
    const why = b?.message ?? b?.error ?? `erro ${r.status}`;
    // A SyncPay só aceita chamadas de IPs liberados no painel dela.
    const ip = /ip|forbidden|n[aã]o autorizad/i.test(String(why)) || r.status === 403 ? " (confira se o IP está liberado no painel da SyncPay)" : "";
    throw new Error(`SyncPay: ${why}${ip}`);
  }
  return b;
}

async function token(c: SyncConfig): Promise<string> {
  const hit = tokens.get(c.gatewayId);
  if (hit && hit.exp > Date.now() + 60_000) return hit.token;
  const b = await call("/api/partner/v1/auth-token", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ client_id: c.clientId, client_secret: c.clientSecret }),
  });
  if (!b?.access_token) throw new Error("SyncPay não devolveu o token de acesso.");
  const secs = Number(b.expires_in ?? 3000);
  tokens.set(c.gatewayId, { token: b.access_token, exp: Date.now() + Math.max(300, secs) * 1000 });
  return b.access_token;
}

const auth = async (c: SyncConfig) => ({ "Content-Type": "application/json", Authorization: `Bearer ${await token(c)}` });

export async function createCharge(c: SyncConfig, p: { amount: number; description: string; webhook: string; payerName?: string }): Promise<Charge> {
  const b = await call("/api/partner/v1/cash-in", {
    method: "POST", headers: await auth(c),
    body: JSON.stringify({ amount: Number(p.amount.toFixed(2)), description: p.description.slice(0, 120), webhook_url: p.webhook }),
  });
  const id = String(b?.identifier ?? b?.data?.identifier ?? b?.id ?? "");
  if (!id) throw new Error("SyncPay não devolveu o id da cobrança.");
  return { externalId: id, code: b?.pix_code ?? b?.data?.pix_code ?? null, status: "waiting", raw: b };
}

// deno-lint-ignore no-explicit-any
export function statusOf(raw: any): string {
  return String(raw?.data?.status ?? raw?.status ?? "").toLowerCase();
}

export async function check(c: SyncConfig, id: string): Promise<{ paid: boolean; raw: unknown; code: string | null }> {
  const b = await call(`/api/partner/v1/transaction/${encodeURIComponent(id)}`, { method: "GET", headers: await auth(c) });
  return { paid: PAID.has(statusOf(b)), raw: b, code: b?.data?.pix_code ?? null };
}

/** Testa as credenciais pedindo um token. */
export async function testAuth(c: SyncConfig) {
  tokens.delete(c.gatewayId);
  await token(c);
}

// deno-lint-ignore no-explicit-any
export function readWebhook(body: any): { externalId: string | null; event: string } {
  const d = body?.data ?? body ?? {};
  const id = d.identifier ?? d.id ?? d.reference_id ?? d.transaction_id ?? body?.identifier ?? null;
  return { externalId: id ? String(id) : null, event: statusOf(body) || "notificacao" };
}
