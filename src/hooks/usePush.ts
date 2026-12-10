// Ligar/desligar as notificações de venda neste aparelho e mandar um teste (função "push" no Supabase).
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useScope } from "@/hooks/useScope";
import { deviceName, keyBytes, pushSupported, swRegistration } from "@/lib/push";

async function callPush<T>(path: "vapid" | "teste"): Promise<T> {
  const { data, error } = await supabase.functions.invoke(`push/${path}`, { body: {} });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const msg = ctx ? await ctx.json().then((j: { error?: string }) => j.error).catch(() => null) : null;
    throw new Error(msg ?? error.message);
  }
  return data as T;
}

type State = "carregando" | "sem-suporte" | "bloqueado" | "desligado" | "ligado";

export function usePush() {
  const scope = useScope();
  const [state, setState] = useState<State>("carregando");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!pushSupported()) return setState("sem-suporte");
    if (Notification.permission === "denied") return setState("bloqueado");
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    setState(sub ? "ligado" : "desligado");
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const enable = async () => {
    setBusy(true);
    try {
      if ((await Notification.requestPermission()) !== "granted") { setState("bloqueado"); return; }
      const reg = await swRegistration();
      if (!reg) throw new Error("Este navegador não aceita notificações.");
      await navigator.serviceWorker.ready;
      const { publicKey } = await callPush<{ publicKey: string }>("vapid");
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey).buffer as ArrayBuffer }));
      const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.from("push_subscriptions").upsert(
        { user_id: u.user?.id, workspace_id: scope.wsId, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, device: deviceName() },
        { onConflict: "endpoint" });
      if (error) throw error;
      setState("ligado");
      toast.success("Notificações de venda ligadas neste aparelho.");
    } catch (e) {
      toast.error(`Não deu para ligar: ${(e as Error).message}`);
    } finally { setBusy(false); }
  };

  const disable = async () => {
    setBusy(true);
    try {
      const sub = await (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription();
      if (sub) { await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint); await sub.unsubscribe(); }
      setState("desligado");
      toast("Notificações desligadas neste aparelho.");
    } finally { setBusy(false); }
  };

  const test = async () => {
    setBusy(true);
    try {
      const r = await callPush<{ ok: boolean; enviadas: number; aparelhos: number; erros: string[]; error?: string }>("teste");
      if (r.error) toast.error(r.error);
      else if (r.ok) toast.success(`Teste enviado para ${r.enviadas} de ${r.aparelhos} aparelho(s). Confira a notificação.`);
      else toast.error(`O teste não chegou: ${r.erros.join("; ")}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally { setBusy(false); }
  };

  return { state, busy, enable, disable, test };
}
