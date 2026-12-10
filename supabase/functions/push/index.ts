// Edge Function "push": notificações no celular (Superflow instalado na tela inicial).
//  POST /push/vapid  (logado)  → chave pública para o navegador assinar (gera as chaves na primeira vez, guardadas no cofre)
//  POST /push/teste  (logado)  → manda uma notificação de teste para os aparelhos da pessoa
//  POST /push/venda  (banco)   → PIX pago: "💰 Venda aprovada" para os aparelhos do espaço (confere o segredo x-push-secret)
// Aparelho que o Apple/Google diz que não existe mais (404/410) é apagado.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const db = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const brl = (n: number) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

type Sub = { id: string; endpoint: string; p256dh: string; auth: string; failures: number };
type Msg = { title: string; body: string; url?: string; tag?: string };

let keys: { publicKey: string; privateKey: string } | null = null;
async function vapid() {
  if (keys) return keys;
  const { data } = await db.rpc("push_read_secret", { _name: "superflow_vapid" });
  if (data) keys = JSON.parse(String(data));
  else {
    const k = webpush.generateVAPIDKeys();
    await db.rpc("push_save_vapid", { _value: JSON.stringify(k) });
    const again = await db.rpc("push_read_secret", { _name: "superflow_vapid" });
    keys = again.data ? JSON.parse(String(again.data)) : k;
  }
  webpush.setVapidDetails("mailto:yangildomourafranca@gmail.com", keys!.publicKey, keys!.privateKey);
  return keys!;
}

/** Manda para cada aparelho; apaga os que não existem mais. Devolve quantos foram e os erros. */
async function sendAll(subs: Sub[], msg: Msg) {
  await vapid();
  let ok = 0;
  const errors: string[] = [];
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: 3600, urgency: "high" });
      ok++;
      await db.from("push_subscriptions").update({ failures: 0, last_ok_at: new Date().toISOString() }).eq("id", s.id);
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode ?? 0;
      errors.push(`${code || ""} ${(e as Error).message}`.trim().slice(0, 160));
      if (code === 404 || code === 410 || s.failures >= 9) await db.from("push_subscriptions").delete().eq("id", s.id);
      else await db.from("push_subscriptions").update({ failures: s.failures + 1 }).eq("id", s.id);
    }
  }));
  return { enviadas: ok, aparelhos: subs.length, erros: errors };
}

async function userOf(req: Request) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data } = await db.auth.getUser(token);
  return data.user ?? null;
}

/** Texto da venda: valor, produto (e extras) e robô. Conta de teste ganha "(teste)". */
async function saleMsg(paymentId: string): Promise<{ ws: string; msg: Msg } | null> {
  const { data: p } = await db.from("payments").select("id,workspace_id,amount,is_test,kind,extra_offer_ids,offers(name),bots(name)").eq("id", paymentId).maybeSingle();
  if (!p) return null;
  const x = p as unknown as { workspace_id: string; amount: number; is_test: boolean; kind: string | null; extra_offer_ids: string[] | null; offers: { name: string } | null; bots: { name: string } | null };
  const extra = x.extra_offer_ids?.length ? ` + ${x.extra_offer_ids.length}` : "";
  const etapa = x.kind && x.kind !== "inicial" ? ` · ${x.kind}` : "";
  return {
    ws: x.workspace_id,
    msg: {
      title: `${x.is_test ? "🧪 Venda de teste" : "💰 Venda aprovada"} · ${brl(x.amount)}`,
      body: `${x.offers?.name ?? "Produto"}${extra}${etapa}${x.bots?.name ? ` — ${x.bots.name}` : ""}`,
      url: "/telegram/financeiro", tag: `venda-${paymentId}`,
    },
  };
}

async function onSale(req: Request) {
  const want = (await db.rpc("push_read_secret", { _name: "superflow_push_hook" })).data;
  if (!want || req.headers.get("x-push-secret") !== want) return json({ error: "não autorizado" }, 401);
  const { payment_id } = await req.json().catch(() => ({}));
  const s = payment_id ? await saleMsg(String(payment_id)) : null;
  if (!s) return json({ ok: false, error: "pagamento não encontrado" });
  const { data: subs } = await db.from("push_subscriptions").select("id,endpoint,p256dh,auth,failures").eq("workspace_id", s.ws).eq("sales", true);
  return json({ ok: true, ...(await sendAll((subs ?? []) as Sub[], s.msg)) });
}

async function onTest(req: Request) {
  const user = await userOf(req);
  if (!user) return json({ error: "Entre no Superflow de novo." }, 401);
  const { data: subs } = await db.from("push_subscriptions").select("id,endpoint,p256dh,auth,failures").eq("user_id", user.id);
  if (!subs?.length) return json({ ok: false, error: "Nenhum aparelho com notificação ligada." });
  const r = await sendAll(subs as Sub[], { title: "💰 Venda aprovada · R$ 24,90 (teste)", body: "Assim vai chegar cada venda dos seus robôs.", url: "/telegram/financeiro", tag: "teste" });
  return json({ ok: r.enviadas > 0, ...r });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const path = new URL(req.url).pathname.replace(/^.*\/push/, "");
  try {
    if (path === "/venda") return await onSale(req);
    if (path === "/vapid") {
      if (!(await userOf(req))) return json({ error: "Entre no Superflow de novo." }, 401);
      return json({ publicKey: (await vapid()).publicKey });
    }
    if (path === "/teste") return await onTest(req);
    return json({ error: "rota desconhecida" }, 404);
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
