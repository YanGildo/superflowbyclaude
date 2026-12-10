// Notificação de venda no celular (como a da SharkBot): ligar neste aparelho e mandar um teste.
import { BellRing, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePush } from "@/hooks/usePush";
import { isIOS, isStandalone } from "@/lib/push";

function Hint({ state }: { state: string }) {
  if (state === "sem-suporte" && isIOS() && !isStandalone())
    return <p className="text-xs text-muted-foreground">No iPhone: abra o Superflow pelo <b>ícone da tela inicial</b> (Compartilhar → Adicionar à Tela de Início) e ligue por lá.</p>;
  if (state === "sem-suporte") return <p className="text-xs text-muted-foreground">Este navegador não aceita notificações. No iPhone, use o app da tela inicial (iOS 16.4 ou mais novo).</p>;
  if (state === "bloqueado") return <p className="text-xs text-destructive">As notificações estão bloqueadas. Libere em Ajustes → Notificações → Superflow (iPhone) ou no cadeado do navegador.</p>;
  return null;
}

export function PushCard() {
  const p = usePush();
  const on = p.state === "ligado";
  return (
    <section className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4" aria-label="Notificação de venda">
      <BellRing className="size-5 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">Notificação de venda no celular</p>
        <p className="text-xs text-muted-foreground">{on ? "Ligada neste aparelho: cada PIX pago chega como “💰 Venda aprovada”." : "Receba “💰 Venda aprovada · valor” a cada venda dos robôs, com o ícone do Superflow."}</p>
        <Hint state={p.state} />
      </div>
      <div className="flex gap-2">
        {on ? (
          <>
            <Button size="sm" onClick={() => void p.test()} disabled={p.busy}>{p.busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}Enviar teste</Button>
            <Button size="sm" variant="ghost" onClick={() => void p.disable()} disabled={p.busy}>Desligar</Button>
          </>
        ) : (
          <Button size="sm" onClick={() => void p.enable()} disabled={p.busy || p.state === "sem-suporte" || p.state === "carregando"}>
            {p.busy && <Loader2 className="size-4 animate-spin" />}Ligar neste aparelho
          </Button>
        )}
      </div>
    </section>
  );
}
