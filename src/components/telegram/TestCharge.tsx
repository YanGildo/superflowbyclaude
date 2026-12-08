// Cobrança de teste: PIX de verdade (R$ 1 a R$ 50) mandado para a sua conta de teste no robô, sem plano nem entrega.
// Para ver o PIX real, a confirmação do gateway e o aviso de venda no grupo de notificações.
import { useState } from "react";
import { FlaskConical, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { tgAdmin } from "@/hooks/useTelegram";

export function TestCharge({ botId }: { botId: string }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("1,00");
  const [busy, setBusy] = useState(false);
  if (!open) return <Button size="sm" variant="outline" onClick={() => setOpen(true)}><FlaskConical className="size-4" />Cobrança de teste</Button>;
  const send = async () => {
    setBusy(true);
    try {
      const r = await tgAdmin<{ valor: number }>({ action: "test_charge", bot_id: botId, amount: Number(value.replace(/\./g, "").replace(",", ".")) });
      toast.success(`PIX de verdade de R$ ${r.valor.toFixed(2).replace(".", ",")} enviado para a sua conta de teste no robô.`);
      setOpen(false);
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="flex w-full flex-wrap items-center gap-2 rounded-md border bg-muted/30 p-2 text-xs">
      <span>PIX <b>de verdade</b> para a sua conta de teste (conta como venda, sem pixel). Valor R$</span>
      <Input value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" aria-label="Valor da cobrança de teste" className="h-8 w-20" />
      <Button size="sm" disabled={busy} onClick={() => void send()}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}Gerar PIX</Button>
      <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
    </div>
  );
}
