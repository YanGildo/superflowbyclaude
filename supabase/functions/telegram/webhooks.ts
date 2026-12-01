// Webhooks de saída: avisam outro sistema (n8n, Make, planilha, CRM...) quando algo acontece.
// O banco coloca o aviso na fila (gatilhos); aqui o agendador envia, a cada minuto, assinado com HMAC-SHA256.
// Falhou: tenta de novo em 1, 2, 4 min (4 tentativas). 5 falhas seguidas desligam o webhook.
import { db } from "./db.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
const MAX_TRIES = 4, MAX_FAILS = 5;

async function sign(secret: string, ts: string, body: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`${ts}.${body}`)));
  return [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Envia um aviso. Cabeçalhos: X-Superflow-Event, X-Superflow-Timestamp e X-Superflow-Signature (sha256=HMAC(segredo, timestamp + "." + corpo)). */
export async function deliver(hook: { url: string; signing_secret: string }, event: string, payload: unknown) {
  const body = JSON.stringify(payload);
  const ts = String(Math.floor(Date.now() / 1000));
  try {
    const r = await fetch(hook.url, {
      method: "POST", signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json", "User-Agent": "Superflow-Webhooks/1", "X-Superflow-Event": event, "X-Superflow-Timestamp": ts, "X-Superflow-Signature": `sha256=${await sign(hook.signing_secret, ts, body)}` },
      body,
    });
    return { ok: r.ok, code: r.status, text: (await r.text().catch(() => "")).slice(0, 500) };
  } catch (e) {
    return { ok: false, code: 0, text: (e as Error).message.slice(0, 500) };
  }
}

async function after(hook: Any, ok: boolean, code: number) {
  const fails = ok ? 0 : (hook.fail_count ?? 0) + 1;
  await db.from("outgoing_webhooks").update({ fail_count: fails, last_status: code, last_at: new Date().toISOString(), ...(fails >= MAX_FAILS ? { active: false } : {}) }).eq("id", hook.id);
  hook.fail_count = fails;
}

export async function runWebhooks() {
  const { data: due } = await db.from("webhook_deliveries").select("id").eq("status", "pendente").lte("next_at", new Date().toISOString()).order("next_at").limit(60);
  if (!due?.length) return 0;
  const { data: rows } = await db.from("webhook_deliveries").update({ status: "enviando" }).in("id", due.map((d) => d.id)).eq("status", "pendente").select("*");
  const hooks = new Map<string, Any>();
  let sent = 0;
  for (const d of (rows ?? []) as Any[]) {
    if (!hooks.has(d.webhook_id)) {
      const { data } = await db.from("outgoing_webhooks").select("*").eq("id", d.webhook_id).maybeSingle();
      hooks.set(d.webhook_id, data);
    }
    const hook = hooks.get(d.webhook_id);
    if (!hook?.active) { await db.from("webhook_deliveries").update({ status: "falhou", response_body: "webhook desligado" }).eq("id", d.id); continue; }
    const r = await deliver(hook, d.event, d.payload);
    const attempts = d.attempts + 1;
    const retry = !r.ok && attempts < MAX_TRIES;
    await db.from("webhook_deliveries").update({
      status: r.ok ? "ok" : retry ? "pendente" : "falhou", attempts, response_code: r.code, response_body: r.text,
      ...(retry ? { next_at: new Date(Date.now() + 2 ** (attempts - 1) * 60_000).toISOString() } : {}),
    }).eq("id", d.id);
    await after(hook, r.ok, r.code);
    if (r.ok) sent++;
  }
  return sent;
}

/** Botão "Testar" da tela: manda um aviso de teste na hora e devolve a resposta. */
export async function testWebhook(id: string) {
  const { data: hook } = await db.from("outgoing_webhooks").select("*").eq("id", id).maybeSingle();
  if (!hook) throw new Error("Webhook não encontrado.");
  const payload = { event: "teste", created_at: new Date().toISOString(), data: { mensagem: "Aviso de teste do Superflow" } };
  const r = await deliver(hook, "teste", payload);
  await db.from("webhook_deliveries").insert({ workspace_id: hook.workspace_id, webhook_id: hook.id, event: "teste", payload, status: r.ok ? "ok" : "falhou", attempts: 1, response_code: r.code, response_body: r.text });
  await after(hook, r.ok, r.code);
  return { ok: r.ok, message: r.ok ? `Recebido (HTTP ${r.code}).` : r.code ? `O endereço respondeu HTTP ${r.code}.` : `Não consegui chegar no endereço: ${r.text}` };
}
