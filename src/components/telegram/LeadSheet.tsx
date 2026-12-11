import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FlaskConical, Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import type { TgLead } from "@/integrations/supabase/types";
import { brl, tgAdmin } from "@/hooks/useTelegram";
import { leadName, useLeadHistory, useLeadMessages } from "@/hooks/useTgPanel";
import { Pill } from "@/components/telegram/Bits";
import { QuickReplies } from "@/components/telegram/TemplatePicker";
import { Bubble, TG_BG, TgText } from "@/components/telegram/flow/Preview";

const when = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function Chat({ lead }: { lead: TgLead }) {
  const msgs = useLeadMessages(lead.id).data ?? [];
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const qc = useQueryClient();
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs.length]);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try { await tgAdmin({ action: "send_message", lead_id: lead.id, text: text.trim() }); setText(""); await qc.invalidateQueries({ queryKey: ["crm", "bot_messages", lead.id] }); }
    catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
  };
  return (
    <section aria-label="Conversa">
      <h3 className="mb-2 text-sm font-medium">Conversa</h3>
      <div className={`flex max-h-[45vh] flex-col gap-1.5 overflow-y-auto rounded-lg p-3 ${TG_BG}`}>
        {!msgs.length && <p className="text-sm text-white/60">Nenhuma mensagem guardada ainda.</p>}
        {/* Como o lead vê: o robô à esquerda, o lead à direita. */}
        {msgs.map((m) => (
          <Bubble key={m.id} out={m.direction === "in"} time={when(m.at)}>
            {m.text ? <TgText text={m.text} /> : <span className="text-white/60">[{m.kind}]</span>}
          </Bubble>
        ))}
        <div ref={end} />
      </div>
      {lead.is_blocked ? <p className="mt-2 text-sm text-muted-foreground">Esse lead bloqueou o robô — não dá para mandar mensagem.</p> : (<>
        <QuickReplies name={lead.first_name} onPick={setText} />
        <form onSubmit={send} className="mt-2 flex gap-2">
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder="Escreva uma mensagem para o lead…" aria-label="Mensagem para o lead" className="min-h-0" />
          <Button type="submit" disabled={busy || !text.trim()} aria-label="Enviar">{busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}</Button>
        </form>
      </>)}
    </section>
  );
}

/** Conta de teste: o dono navega pelo funil com PIX falso, entregáveis liberados e sem contar nas métricas. */
function TestToggle({ lead }: { lead: TgLead }) {
  const [on, setOn] = useState(!!lead.is_test);
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const set = async (v: boolean) => {
    setBusy(true);
    try { await tgAdmin({ action: "set_test_lead", lead_id: lead.id, on: v }); setOn(v); await qc.invalidateQueries({ queryKey: ["crm"] }); toast.success(v ? "Conta de teste ligada." : "Conta de teste desligada."); }
    catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
  };
  return (
    <label className="flex items-start gap-3 rounded-lg border p-3">
      <Switch checked={on} disabled={busy} onCheckedChange={(v) => void set(v)} aria-label="Conta de teste" className="mt-0.5" />
      <span className="text-sm">
        <span className="flex items-center gap-1.5 font-medium"><FlaskConical className="size-4" />Conta de teste (a sua)</span>
        <span className="block text-xs text-muted-foreground">PIX de mentira (aprova no “Verificar status”), entrega liberada todas as vezes, nada conta nas vendas. No ☰ do robô aparecem /proxima (pula a espera) e /recomecar (zera o teste). O ▶ dos blocos no Quadro manda para esta conta.</span>
      </span>
    </label>
  );
}

/** Ficha do lead: compras, acessos e conversa com o robô. */
export function LeadSheet({ lead, onClose }: { lead: TgLead | null; onClose: () => void }) {
  const h = useLeadHistory(lead?.id ?? null).data;
  return (
    <Sheet open={!!lead} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        {lead && (
          <>
            <SheetHeader>
              <SheetTitle className="font-heading">{leadName(lead)}</SheetTitle>
              <SheetDescription>
                {lead.username ? `@${lead.username} · ` : ""}ID {lead.telegram_user_id}{lead.start_param ? ` · origem: ${lead.start_param}` : ""} · gastou {brl(lead.total_spent)}
              </SheetDescription>
            </SheetHeader>
            <div className="mt-4 space-y-5">
              <TestToggle key={lead.id} lead={lead} />
              <section aria-label="Compras">
                <h3 className="mb-2 text-sm font-medium">Compras</h3>
                {!h?.payments.length ? <p className="text-sm text-muted-foreground">Nenhum PIX gerado.</p> : (
                  <ul className="space-y-1 text-sm">{h.payments.map((p) => (
                    <li key={p.id} className="flex items-center gap-2"><span className="w-24 text-xs text-muted-foreground">{when(p.created_at)}</span>
                      <span className="flex-1 truncate">{p.offers?.name ?? "—"}</span><span>{brl(p.amount)}</span>
                      <Pill tone={p.status === "pago" ? "good" : p.status === "gerado" ? "warn" : "muted"}>{p.status === "gerado" ? "pendente" : p.status === "teste" ? "🧪 teste" : p.status}</Pill></li>
                  ))}</ul>
                )}
              </section>
              <section aria-label="Acessos">
                <h3 className="mb-2 text-sm font-medium">Acessos</h3>
                {!h?.subs.length ? <p className="text-sm text-muted-foreground">Nenhum acesso.</p> : (
                  <ul className="space-y-1 text-sm">{h.subs.map((s) => (
                    <li key={s.id} className="flex items-center gap-2"><span className="flex-1 truncate">{s.vip_groups?.title ?? "—"}</span>
                      <span className="text-xs text-muted-foreground">{s.ends_at ? `até ${new Date(s.ends_at).toLocaleDateString("pt-BR")}` : "vitalício"}</span>
                      <Pill tone={s.status === "ativa" ? "good" : "muted"}>{s.status}</Pill></li>
                  ))}</ul>
                )}
              </section>
              <Chat lead={lead} />
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
